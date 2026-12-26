/* Bản website của Chấm Phiếu: đăng nhập Google và đồng bộ qua Firebase của Sổ điểm.
   Dữ liệu nằm ở data/users/<mã tài khoản>/…, quy tắc Firebase chỉ cho chính tài khoản đó đọc và ghi. */
const V = '10.12.2', base = `https://www.gstatic.com/firebasejs/${V}`;
const cfg = window.FIREBASE_CONFIG;
let auth, au, fs, fdb, user = null, started = false;

const btn = document.createElement('button');
btn.className = 'btn sm'; btn.id = 'loginBtn'; btn.type = 'button'; btn.hidden = true;
const line = document.createElement('div'); line.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap';
const sy = document.querySelector('#sync'); sy.before(line); line.append(sy, btn);
const say = (kind, text) => setSync(kind, text);

const fail = e => { const code = String((e && e.code) || 'unavailable').replace(/^.*\//, '').replace(/-/g, '_'); return Object.assign(new Error((e && e.message) || code), { code }); };
const wrapCol = c => ({
  doc: id => wrapDoc(fs.doc(c, id)),
  onSnapshot: (cb, err) => fs.onSnapshot(c, { includeMetadataChanges: true },
    s => cb({ metadata: s.metadata, docs: s.docs.map(d => ({ id: d.id, data: () => d.data() })) }),
    e => { const x = fail(e); err(x); if (x.code === 'permission_denied') say('bad', 'Firebase chưa cho lưu, hãy kiểm tra quy tắc bảo mật'); }),
});
const wrapDoc = d => ({
  collection: n => wrapCol(fs.collection(d, n)),
  set: v => fs.setDoc(d, JSON.parse(JSON.stringify(v))).catch(e => { throw fail(e); }),
  delete: () => fs.deleteDoc(d).catch(e => { throw fail(e); }),
});
window.claude = { use: async n => !user ? null : n === 'db' ? { collection: p => wrapCol(fs.collection(fdb, p)) } : n === 'user' ? { id: async () => user.uid } : null };

/* Chỉ đồng bộ khi người chưa đăng nhập bị từ chối đọc: tránh đưa đáp án lên một kho đang mở. */
async function locked() {
  const r = await fetch(`https://firestore.googleapis.com/v1/projects/${cfg.projectId}/databases/(default)/documents/data/users/${user.uid}/khoa?key=${cfg.apiKey}`);
  return r.status === 403 || r.status === 401;
}
async function begin() {
  if (started) return; started = true;
  try { if (!await locked()) { say('bad', 'Kho dữ liệu chưa được khoá, chỉ lưu trên máy này'); return; } }
  catch (e) { started = false; say('bad', 'Chưa kết nối được, vẫn lưu trên máy này'); setTimeout(() => user && begin(), 15000); return; }
  cloud.start();
}

const WHY = {
  popup_blocked: 'Trình duyệt chặn cửa sổ đăng nhập. Hãy cho phép cửa sổ bật lên rồi bấm lại.',
  unauthorized_domain: 'Firebase chưa cho phép địa chỉ web này đăng nhập.',
  operation_not_allowed: 'Firebase chưa bật đăng nhập Google.',
  configuration_not_found: 'Firebase chưa bật đăng nhập Google.',
  network_request_failed: 'Không có mạng, hãy thử lại.',
};
btn.addEventListener('click', async () => {
  if (user) {
    if (cloud.ready && cloud.pending().length) { toast('Đang đồng bộ dở, đợi vài giây rồi đăng xuất.'); return; }
    await au.signOut(auth);
    if (cloud.ready) { try { localStorage.removeItem('omr-v1'); } catch (e) {} } // máy dùng chung không giữ lại đáp án và điểm
    location.reload(); return;
  }
  btn.disabled = true;
  try { const p = new au.GoogleAuthProvider(); p.setCustomParameters({ prompt: 'select_account' }); await au.signInWithPopup(auth, p); }
  catch (e) { const c = fail(e).code; if (!['popup_closed_by_user', 'cancelled_popup_request'].includes(c)) toast(WHY[c] || 'Không đăng nhập được (' + c + ').'); }
  btn.disabled = false;
});

try {
  const app = await import(`${base}/firebase-app.js`);
  [au, fs] = await Promise.all([import(`${base}/firebase-auth.js`), import(`${base}/firebase-firestore.js`)]);
  const a = app.initializeApp(cfg, 'cham-phieu');
  auth = au.getAuth(a); auth.languageCode = 'vi'; fdb = fs.getFirestore(a);
  au.onAuthStateChanged(auth, u => {
    if (user && !u && started) { location.reload(); return; }
    user = u; btn.hidden = false; btn.textContent = u ? 'Đăng xuất' : 'Đăng nhập Google';
    btn.title = u ? u.email || '' : '';
    if (u) begin(); else say('off', 'Chưa đăng nhập, chỉ lưu trên máy này');
  });
} catch (e) { say('bad', 'Không tải được phần đăng nhập, chỉ lưu trên máy này'); }
