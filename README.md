# Sổ Tay Chi Tiêu Gia Đình (`chitieuapp2`)

Ứng dụng PWA quản lý thu nhập, chi tiêu và ngân sách gia đình đa tiền tệ (**₩ KRW** & **₫ VND**), đồng bộ thời gian thực và hỗ trợ ngoại tuyến trên nền **Firebase Authentication + Cloud Firestore**.

🌐 Tên miền triển khai: **https://vnchitieu.io.vn**

---

## ✨ Tính năng nổi bật

- **Đa ví & Chuyển tiền nội bộ (`⇄ Chuyển ví`)**: Tạo không giới hạn ví gia đình/cá nhân/tiết kiệm, kéo thả đổi thứ tự ví, chuyển tiền qua lại giữa các ví mà không làm phình ảo Tổng Thu/Chi, và xóa ví an toàn (tự động chuyển giao dịch sang ví khác, không để sót dữ liệu mồ côi).
- **Đa tiền tệ chuẩn xác (`₩ KRW` & `₫ VND`)**: Tách biệt hoàn toàn số liệu tổng hợp, biểu đồ và hạn mức theo từng đơn vị tiền tệ; tự động ghi nhớ loại tiền tệ theo từng ví và đổi bộ nút nhập nhanh (`+1k / +5k / +10k / +50k` cho KRW, `+20k / +50k / +100k / +500k` cho VND).
- **Hạn mức ngân sách tháng & Giao dịch định kỳ**:
  - Đặt hạn mức chi tiêu tháng cho từng ví với thanh tiến độ trực quan (cảnh báo vàng ở mức `80%`, báo đỏ khi vượt `100%`).
  - Lưu các khoản cố định hàng tháng (tiền nhà, điện nước, internet, lương...) để nhắc và ghi chỉ với **1 chạm**.
- **Giao diện 4 mùa Hàn Quốc + Chế độ Sáng / Tối (`Dark Mode`)**:
  - 4 chủ đề Xuân (봄) · Hạ (여름) · Thu (가을) · Đông (겨울) hoạt động mượt cả ở nền **Sáng**, **Tối** và **Tự động theo thiết bị**, không giật lag trên điện thoại.
- **Báo cáo & Phân tích trực quan**:
  - Lọc kết hợp theo từ khóa (hỗ trợ tiếng Việt không dấu), kỳ thống kê, loại giao dịch, danh mục, nguồn tiền và thành viên gia đình (`Vợ`, `Chồng`, `Chung`...).
  - Biểu đồ cột **Xu hướng Thu - Chi 6 tháng** và biểu đồ tròn **Cơ cấu chi tiêu theo danh mục**.
- **An toàn dữ liệu & Hỗ trợ Offline**:
  - Bật sẵn bộ nhớ đệm ngoại tuyến Firestore (`enablePersistence`) + PWA Service Worker giúp ghi chép ngay cả khi mất sóng (tự đồng bộ khi có mạng).
  - Hoàn tác xóa giao dịch (**Hoàn tác 1 chạm** trên thông báo).
  - Sao lưu & Khôi phục toàn bộ dữ liệu tất cả các ví bằng file `.json` hoặc xuất bảng tính Excel `.csv` (đã bọc chống lỗi công thức Excel).

---

## 🔒 Triển khai Firestore Security Rules

File cấu hình phân quyền bảo mật nằm tại [`firestore.rules`](./firestore.rules) (cô lập tuyệt đối dữ liệu theo `request.auth.uid`, kiểm tra kiểu dữ liệu giao dịch và khóa dữ liệu phiên bản cũ).

Để cập nhật rules lên Firebase Console:
1. Mở **Firebase Console** → dự án `chitieucacnhan` → **Firestore Database** → tab **Rules**.
2. Dán toàn bộ nội dung file [`firestore.rules`](./firestore.rules) và nhấn **Publish** (hoặc chạy `firebase deploy --only firestore:rules` qua Firebase CLI).

---

## 🧪 Kiểm thử tự động

Chạy kiểm tra cú pháp và toàn bộ unit tests (không cần cài thêm thư viện ngoài):

```sh
node --test tests/*.test.cjs
```

Chạy bộ kiểm thử giao diện trình duyệt (tùy chọn, yêu cầu `playwright`):

```sh
node tests/browser-regression.cjs
```
