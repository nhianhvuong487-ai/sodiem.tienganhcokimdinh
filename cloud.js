/* Kết nối Firebase: đăng nhập Google → Firestore dùng chung + đếm người vào.
   Cấu hình nằm trong firebase-config.js. Nếu chưa có cấu hình, web chỉ lưu trên trình duyệt. */
const FIREBASE_VERSION = '10.12.2';
const COL_USERS = 'sodiem_users';
const ONLINE_MS = 150 * 1000;      // còn hoạt động trong 2,5 phút gần nhất = đang online
const BEAT_MS = 60 * 1000;
const CACHE_KEY = 'so-diem-data-v1';

(async () => {
  const app = window.SoDiem;
  if (!app) return;
  const cfg = window.FIREBASE_CONFIG;
  if (!cfg || !cfg.projectId || !cfg.apiKey) { app.setStatus('local'); if (app.localOnly) app.localOnly(); return; }
  const needLogin = window.REQUIRE_LOGIN !== false;
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  let fs, db, au, auth;
  try {
    const base = `https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}`;
    const { initializeApp } = await import(`${base}/firebase-app.js`);
    fs = await import(`${base}/firebase-firestore.js`);
    const fbApp = initializeApp(cfg);
    db = fs.getFirestore(fbApp);
    if (needLogin) { au = await import(`${base}/firebase-auth.js`); auth = au.getAuth(fbApp); }
  } catch (err) {
    app.setStatus('error', err);
    if (app.localOnly) app.localOnly();
    authMsg('Không tải được hệ thống đăng nhập. Kiểm tra mạng rồi tải lại trang.');
    return;
  }

  // ---------- Dữ liệu dùng chung ----------
  let connected = false;
  function connect() {
    if (connected) return;
    connected = true;
    app.connectCloud({
      DELETE: fs.deleteField(),
      write: (col, id, patch) => fs.setDoc(fs.doc(db, col, id), patch, { merge: true }),
      replace: (col, id, obj) => fs.setDoc(fs.doc(db, col, id), obj),
      async loadAll(cols) {
        const out = {};
        for (const c of cols) {
          const snap = await fs.getDocs(fs.collection(db, c));
          out[c] = snap.docs.map(d => ({ id: d.id, data: d.data() }));
        }
        return out;
      },
      subscribe(cols, onDoc, onError) {
        cols.forEach(c => fs.onSnapshot(fs.collection(db, c), snap => {
          snap.docChanges().forEach(ch => onDoc(c, ch.doc.id, ch.type === 'removed' ? null : ch.doc.data()));
        }, onError));
      },
    });
  }
  if (!needLogin) { connect(); return; }

  // ---------- Màn hình đăng nhập ----------
  function authMsg(t) { const m = $('authMsg'); if (m) m.textContent = t || ''; }
  function lock(on) { document.documentElement.classList.toggle('need-login', on); }
  const CONFIG_ERRORS = ['auth/operation-not-allowed', 'auth/unauthorized-domain', 'auth/configuration-not-found', 'auth/invalid-api-key'];
  async function signIn() {
    authMsg('Đang mở cửa sổ đăng nhập…');
    const provider = new au.GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    try {
      await au.signInWithPopup(auth, provider);
      authMsg('');
    } catch (e) {
      const code = e && e.code || '';
      if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') {
        authMsg('Đang chuyển sang trang đăng nhập Google…');
        try { await au.signInWithRedirect(auth, provider); } catch (e2) { showError(e2); }
        return;
      }
      showError(e);
    }
  }
  function showError(e) {
    const code = e && e.code || '';
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') { authMsg('Bạn đã đóng cửa sổ đăng nhập. Bấm lại nút để thử lần nữa.'); return; }
    if (code === 'auth/network-request-failed') { authMsg('Mất kết nối mạng. Kiểm tra mạng rồi thử lại.'); return; }
    if (CONFIG_ERRORS.includes(code)) {
      authMsg(code === 'auth/unauthorized-domain'
        ? 'Firebase chưa cho phép đăng nhập từ địa chỉ web này. Người quản lý cần thêm tên miền vào Authentication → Settings → Authorized domains.'
        : 'Đăng nhập Google chưa được bật trong Firebase. Người quản lý cần bật Google ở Authentication → Sign-in method.');
      $('authBypass').hidden = false;   // chỉ hiện khi Firebase chưa cấu hình xong, để không bị khoá ngoài
      return;
    }
    authMsg('Không đăng nhập được (' + (code || (e && e.message) || 'lỗi lạ') + '). Thử lại sau.');
  }
  $('googleBtn').addEventListener('click', signIn);
  $('authBypass').addEventListener('click', () => { lock(false); $('authBypass').hidden = true; connect(); });
  try { await au.getRedirectResult(auth); } catch (e) { showError(e); }

  // ---------- Tài khoản ở góc trên ----------
  function showUser(u) {
    $('userWrap').hidden = !u;
    if (!u) return;
    const name = u.displayName || u.email || 'Tài khoản';
    $('userName').textContent = name;
    $('userEmail').textContent = u.email || '';
    const img = $('userAvatar');
    if (u.photoURL) { img.src = u.photoURL; img.hidden = false; $('userInitial').textContent = ''; }
    else { img.hidden = true; $('userInitial').textContent = name.trim().slice(0, 1).toUpperCase(); }
  }
  $('signOutBtn').addEventListener('click', async () => {
    if (!confirm('Đăng xuất khỏi Sổ Điểm?')) return;
    try { localStorage.removeItem(CACHE_KEY); } catch (e) { /* bỏ qua */ }   // máy dùng chung: không để lại điểm
    await au.signOut(auth);
    location.reload();
  });
  document.addEventListener('click', e => {
    const ub = e.target.closest('#userBtn'), pb = e.target.closest('#presenceBtn');
    if (ub) { $('userMenu').hidden = !$('userMenu').hidden; $('presencePop').hidden = true; return; }
    if (pb) { $('presencePop').hidden = !$('presencePop').hidden; $('userMenu').hidden = true; renderPresence(); return; }
    if (!e.target.closest('#userMenu')) $('userMenu').hidden = true;
    if (!e.target.closest('#presencePop')) $('presencePop').hidden = true;
  });

  // ---------- Đếm người vào / đang online ----------
  let users = [], me = null, beatTimer = null, presenceOk = true;
  const ms = t => !t ? 0 : typeof t.toMillis === 'function' ? t.toMillis() : typeof t === 'number' ? t : t.seconds ? t.seconds * 1000 : t.__ts || 0;
  function ago(t) {
    const s = Math.max(0, (Date.now() - t) / 1000);
    if (s < 90) return 'vừa xong';
    if (s < 3600) return Math.round(s / 60) + ' phút trước';
    if (s < 86400) return Math.round(s / 3600) + ' giờ trước';
    const d = new Date(t);
    return `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`;
  }
  function renderPresence() {
    $('presenceWrap').hidden = false;
    const now = Date.now();
    const list = users.map(u => ({ ...u, t: u.id === (me && me.uid) ? now : ms(u.lastSeen) }))
      .sort((a, b) => b.t - a.t);
    const online = list.filter(u => now - u.t < ONLINE_MS);
    $('onlineCnt').textContent = presenceOk ? online.length : '?';
    $('visitCnt').textContent = presenceOk ? list.length : '?';
    const pop = $('presencePop');
    if (pop.hidden) return;
    if (!presenceOk) {
      pop.innerHTML = '<div class="pp-empty">Chưa đếm được người vào: cần cập nhật quy tắc Firestore cho mục <b>sodiem_users</b>.</div>';
      return;
    }
    const row = u => {
      const on = now - u.t < ONLINE_MS;
      const av = u.photo ? `<img src="${esc(u.photo)}" alt="" referrerpolicy="no-referrer">` : `<span>${esc((u.name || u.email || '?').trim().slice(0, 1).toUpperCase())}</span>`;
      return `<div class="pp-row"><div class="pp-av ${on ? 'on' : ''}">${av}</div>
        <div class="pp-who"><b>${esc(u.name || u.email || 'Không tên')}${u.id === (me && me.uid) ? ' <i>(bạn)</i>' : ''}</b><small>${esc(u.email || '')}</small></div>
        <div class="pp-when ${on ? 'on' : ''}">${on ? '● Đang online' : esc(ago(u.t))}<small>${u.visits ? u.visits + ' lượt vào' : ''}</small></div></div>`;
    };
    pop.innerHTML = `<div class="pp-head"><b>🟢 ${online.length} đang online</b><span>👥 ${list.length} người đã vào</span></div>
      <div class="pp-list">${list.map(row).join('') || '<div class="pp-empty">Chưa có ai.</div>'}</div>`;
  }
  async function beat(first) {
    if (!me || document.visibilityState === 'hidden') return;
    const ref = fs.doc(db, COL_USERS, me.uid);
    const data = { name: me.displayName || '', email: me.email || '', photo: me.photoURL || '', lastSeen: fs.serverTimestamp() };
    try {
      if (first) {
        const snap = await fs.getDoc(ref);
        if (!snap.exists()) data.firstSeen = fs.serverTimestamp();
        data.visits = fs.increment(1);
      }
      await fs.setDoc(ref, data, { merge: true });
    } catch (e) { presenceOk = false; renderPresence(); }
  }
  function startPresence(u) {
    me = u;
    renderPresence();
    beat(true);
    clearInterval(beatTimer);
    beatTimer = setInterval(() => { beat(false); renderPresence(); }, BEAT_MS);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { beat(false); renderPresence(); } });
    fs.onSnapshot(fs.collection(db, COL_USERS), snap => {
      presenceOk = true;
      users = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      renderPresence();
    }, () => { presenceOk = false; renderPresence(); });
  }

  au.onAuthStateChanged(auth, u => {
    showUser(u);
    if (!u) { lock(true); app.setStatus('local'); return; }
    lock(false);
    authMsg('');
    connect();
    startPresence(u);
  });
})();
