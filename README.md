# 🐺 Ma Sói Không Quản Trò (No-Moderator • 5–20 Người Chơi)

Ứng dụng web game **Ma Sói tự động hóa hoàn toàn vai trò Quản Trò** dành cho nhóm bạn từ **5 đến 20 người chơi** cùng chơi online (giao tiếp qua Discord/tin nhắn hoặc ngồi cafe nói chuyện trực tiếp).

- **Frontend:** React + TypeScript + Vite + Tailwind CSS v4 (Mobile-First, Dark Mode huyền bí).
- **Backend:** Firebase Spark Plan (miễn phí): **Anonymous Auth** + **Cloud Firestore** (mô hình **1 document duy nhất/phòng**) + **Firebase Hosting**.
- **Không cần Cloud Functions, không gọi AI/Gemini API khi chơi** — toàn bộ luật chơi là State Machine thuần TypeScript (`src/game/engine.ts`).
- **Tùy chọn lưu lịch sử sau ván:** Tải file JSON cục bộ (luôn bật) hoặc lưu/nối vào `ma-soi-history.json` trên **Google Drive của chủ phòng** (`src/services/historyStorage.ts`).

---

## ⚠️ Lưu ý mô hình bảo mật nhóm bạn (UI Masking)

Để chạy hoàn toàn miễn phí trên **Firebase Spark Plan** (không dùng Cloud Functions) và tối ưu lượt đọc/ghi xuống mức thấp nhất cho bàn 20 người, toàn bộ trạng thái phòng được lưu trong **1 document duy nhất** `rooms/{roomCode}`.

- Các vai trò bí mật (`role`), thông báo Bán Sói bị cắn (`cursedBittenUid`), lựa chọn ban đêm (`nightActions`), và tên người vote ở chế độ `Chỉ hiện số phiếu` được **ẩn bằng giao diện React (UI Masking)** cho đến khi kết thúc ván (`GAME_OVER`).
- Mô hình này phù hợp cho **nhóm bạn chơi vui công bằng**, không phù hợp nếu người chơi cố tình mở DevTools để đọc raw Firestore snapshot.
- `firestore.rules` đã được thiết kế để:
  - Bắt buộc đăng nhập Anonymous Auth (`request.auth != null`).
  - Chặn `list` công khai (ngăn quét phòng & tốn quota).
  - Chặn `delete` phòng.
  - Giới hạn mã phòng đúng 5 ký tự `[A-Z0-9]{5}`, số người tối đa `<= 20`, tên hiển thị `1..20` ký tự, lịch sử `<= 80` dòng.
  - Tách quyền: thao tác cá nhân (`dayVotes`, `nightActions`, `readyToVote`, `roleAck`, `hunterShot.targetUid`) chỉ cho chính chủ sửa đúng khóa `uid` của mình; thao tác hệ thống/chuyển pha kiểm tra `stateVersion + 1`.

---

## 🚀 1. Chạy cục bộ ngay lập tức (không cần Firebase)

```bash
npm install
npm run dev
```

Mở trình duyệt tại URL Vite hiển thị (mặc định `http://localhost:5173`).  
Nếu chưa điền file `.env`, ứng dụng tự bật sẵn **Chế độ Test Cục Bộ + Bot** — bạn có thể tạo phòng, thử đổi số người `5–20`, đổi 4 bộ Role, bấm **"Chế độ Test (Điền Bot)"**, chơi thử trọn vẹn 1 ván từ Đêm → Sáng → Thảo luận → Bỏ phiếu → Kết thúc ván và kiểm tra Bảng luật chơi động.

---

## 🔥 2. Hướng dẫn gắn Firebase Spark Plan & Deploy Hosting

### Bước 1: Tạo Project & Bật dịch vụ
1. Truy cập [Firebase Console](https://console.firebase.google.com/) → **Add project** (giữ nguyên gói miễn phí **Spark Plan**, không cần gắn thẻ).
2. Vào **Authentication** → **Sign-in method** → bật **Anonymous** → **Save**.
3. Vào **Firestore Database** → **Create database** → chọn vị trí gần Việt Nam (ví dụ `asia-southeast1` Singapore) → chọn chế độ khởi tạo bất kỳ (bạn sẽ deploy `firestore.rules` ở bước sau).
4. Vào **Project Settings** (biểu tượng bánh răng) → mục **Your apps** → thêm **Web App (`</>`)** → sao chép đối tượng `firebaseConfig`.

### Bước 2: Điền biến môi trường `.env`
```bash
cp .env.example .env
```
Điền đủ 6 khóa `VITE_FIREBASE_*` từ `firebaseConfig`:
```env
VITE_FIREBASE_API_KEY=...
VITE_FIREBASE_AUTH_DOMAIN=...
VITE_FIREBASE_PROJECT_ID=...
VITE_FIREBASE_STORAGE_BUCKET=...
VITE_FIREBASE_MESSAGING_SENDER_ID=...
VITE_FIREBASE_APP_ID=...
```

### Bước 3: Kiểm thử & Deploy lên Firebase Hosting + Firestore Rules
```bash
cp .firebaserc.example .firebaserc
# Sửa "your-firebase-project-id" thành Project ID của bạn

npm run build
npx firebase-tools login
npx firebase-tools deploy --only firestore:rules,hosting
```
Sau khi deploy xong, Firebase cung cấp đường dẫn miễn phí dạng `https://<project-id>.web.app` để cả nhóm mở bằng điện thoại chơi ngay.

---

## 🌐 2B. Deploy online miễn phí bằng GitHub Pages (tự động)

Repo đã kèm sẵn workflow `.github/workflows/deploy-pages.yml` để mỗi lần push lên `main` sẽ tự chạy test, build và xuất bản lên **GitHub Pages**.

1. Trong repo GitHub, vào **Settings → Pages → Build and deployment → Source** → chọn **GitHub Actions**.
2. *(Tùy chọn để chơi online nhiều máy qua Firebase ngay trên link GitHub Pages)*: vào **Settings → Secrets and variables → Actions → New repository secret** và thêm các biến từ `.env.example`:
   - `VITE_FIREBASE_API_KEY`
   - `VITE_FIREBASE_AUTH_DOMAIN`
   - `VITE_FIREBASE_PROJECT_ID`
   - `VITE_FIREBASE_STORAGE_BUCKET`
   - `VITE_FIREBASE_MESSAGING_SENDER_ID`
   - `VITE_FIREBASE_APP_ID`
   - *(Tùy chọn)* `VITE_GOOGLE_DRIVE_CLIENT_ID`
3. Trong **Firebase Console → Authentication → Settings → Authorized domains**, thêm domain `kendyhuynh.github.io` (không kèm `https://` hay `/ma-soi-online`).
4. Sau khi thêm Secrets, vào tab **Actions → Deploy to GitHub Pages → Run workflow** để build lại với cấu hình mới.

---

## 💾 3. Tùy chọn: Lưu lịch sử ván đấu lên Google Drive (chỉ Chủ phòng)

Module `src/services/historyStorage.ts` tách biệt hoàn toàn với logic game và **không bao giờ tự gọi Drive API trong lúc đang chơi**. Chủ phòng chỉ kích hoạt thủ công ở màn `GAME_OVER`.

1. Vào [Google Cloud Console](https://console.cloud.google.com/) → chọn đúng Project Firebase (hoặc tạo project mới).
2. Vào **APIs & Services → Library** → tìm **Google Drive API** → **Enable**.
3. Vào **APIs & Services → OAuth consent screen**:
   - Chọn **External**, điền tên app & email liên hệ.
   - Thêm scope tối thiểu: `https://www.googleapis.com/auth/drive.file`.
   - Thêm email Google của chủ phòng vào mục **Test users** (khi app ở trạng thái Testing).
4. Vào **APIs & Services → Credentials → Create Credentials → OAuth client ID**:
   - Application type: **Web application**.
   - **Authorized JavaScript origins**: thêm:
     - `http://localhost:5173` (khi dev cục bộ)
     - `https://<your-project-id>.web.app` (URL Firebase Hosting)
     - `https://<your-project-id>.firebaseapp.com`
5. Sao chép **Client ID** và điền vào `.env`:
   ```env
   VITE_GOOGLE_DRIVE_CLIENT_ID=1234567890-xxxx.apps.googleusercontent.com
   ```
6. Khi build lại (`npm run build && npx firebase-tools deploy`), nút **"Lưu ván đấu lên Drive"** sẽ dùng Google Identity Services xin quyền ghi duy nhất file `ma-soi-history.json` do chính app tạo ra. Nếu chưa cấu hình biến này, nút **"Tải lịch sử (.json)"** vẫn luôn hoạt động bình thường.

---

## 📊 4. Ước tính lượt đọc/ghi Firestore (Firebase Spark Plan)

Hạn mức miễn phí hàng ngày của Firebase Spark Plan:
- **50,000 reads / ngày**
- **20,000 writes / ngày**
- **20,000 deletes / ngày**

Với mô hình **1 document duy nhất** (`rooms/{roomCode}`), **không có đồng hồ đếm giây trên server**, **không có khung chat**, **1 `onSnapshot` listener/người chơi**, mỗi lượt ghi làm phát sinh khoảng `N` lượt đọc (fan-out cho `N` thiết bị đang mở):

| Hạng mục ước tính (1 ván ~4 vòng) | Bàn **7 người** | Bàn **12 người** | Bàn **20 người** |
|---|---:|---:|---:|
| Tạo phòng + người chơi vào sảnh | 8 writes | 13 writes | 21 writes |
| Bắt đầu + Xác nhận xem bài (`roleAck`) | 8 writes | 13 writes | 21 writes |
| Chuyển pha (4 vòng: Đêm 1/2, Sáng/Trăn trối, Thảo luận, Vote, Thợ Săn) | ~20 writes | ~24 writes | ~28 writes |
| Hành động Đêm (Sói, Bảo Vệ, Tiên Tri, Phù Thủy) × 4 vòng | ~18 writes | ~22 writes | ~30 writes |
| Đánh dấu "Sẵn sàng bỏ phiếu" + Vote ban ngày (có ~20% đổi phiếu) × 4 vòng | ~35 writes | ~60 writes | ~100 writes |
| **Tổng Writes / 1 ván** | **~89 writes** | **~132 writes** | **~200 writes** |
| **Tổng Reads / 1 ván** (fan-out `× N` + mở trang/F5) | **~640 reads** | **~1,600 reads** | **~4,050 reads** |
| **Số ván tối đa / ngày (Spark miễn phí)** | **~75 ván/ngày** | **~30 ván/ngày** | **~12 ván/ngày** |

> 💡 **Mẹo tối ưu thêm:** Nút **"Chơi ván mới (Giữ nguyên phòng)"** tái sử dụng lại document phòng hiện có, nên các ván tiếp theo còn tiết kiệm thêm `N` lượt ghi vào sảnh!

---

## 🛠️ 5. Cấu trúc thư mục & Kiểm thử

```text
src/
├── game/
│   ├── types.ts          # Định nghĩa RoomDoc, PlayerState, RoleId, HostSettings
│   ├── roles.ts          # 8 vai chuẩn, công thức wolfTotal(n), 4 bộ chia bài & validation
│   ├── engine.ts         # State Machine thuần TypeScript (đêm/ngày/Bán Sói/Thợ Săn/Thằng Ngố)
│   ├── rulesGuide.ts     # Bộ tính toán luật chơi động client-side + xuất text Discord/Zalo
│   └── __tests__/        # Unit tests Vitest
├── services/
│   ├── firebase.ts       # Khởi tạo an toàn Firebase Auth + Firestore
│   ├── roomTransport.ts  # RoomTransport (Firestore 1-doc + Local Test Mode)
│   ├── sessionStorage.ts # Khôi phục phiên qua localStorage khi F5/mở khóa màn hình
│   ├── historyStorage.ts # Xuất JSON & tích hợp Google Drive OAuth tách biệt
│   └── cafeAudio.ts      # Web Speech API tiếng Việt & Web Audio chime cho chế độ Cafe
├── hooks/
│   ├── useCountdown.ts       # Đếm ngược thuần client
│   ├── useActionCooldown.ts  # Quota guard cooldown 2 giây
│   └── useRoomSession.ts     # Quản lý 1 onSnapshot + coordinator auto-advance
└── components/
    ├── HomeScreen.tsx
    ├── TopBar.tsx
    ├── LobbyView.tsx
    ├── RulesGuidePanel.tsx
    ├── RulesGuideModal.tsx
    ├── RoleCardHold.tsx
    ├── PlayerGrid.tsx
    ├── NightPhaseView.tsx
    ├── DayPhaseView.tsx
    └── GameOverView.tsx
```

Chạy kiểm thử & build:
```bash
npm run test       # Chạy unit tests Vitest cho state machine & luật động
npm run typecheck  # Kiểm tra kiểu TypeScript
npm run build      # Build production ra thư mục dist/
```
