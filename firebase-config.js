/* Cấu hình Firebase của dự án "so-diem" (cấu hình web, không phải mật khẩu).
   Đặt lại thành null nếu muốn web chỉ lưu điểm trên trình duyệt của từng máy. */
window.FIREBASE_CONFIG = {
  apiKey: 'AIzaSyBO-wxJFx3BejFT190gpq1VK0SFxgnVCDQ',
  authDomain: 'so-diem.firebaseapp.com',
  projectId: 'so-diem',
  storageBucket: 'so-diem.firebasestorage.app',
  messagingSenderId: '4611293757',
  appId: '1:4611293757:web:4e627e5eaf81a3ffd7a054',
};

/* Bắt buộc đăng nhập Google trước khi vào web: true = bật, false = tắt (ai có link cũng vào được như trước). */
window.REQUIRE_LOGIN = false;
