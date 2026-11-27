# Chùa An Lạc – chùa ảo 3D trên web

Không gian chùa Việt 3D chạy trên trình duyệt: đi dạo sân chùa, thắp nhang, thỉnh chuông, tụng kinh, ngắm hồ sen.
Công nghệ: **React 19 + Three.js** (React Three Fiber, drei, postprocessing) và **zustand**.

## Chạy thử

```bash
npm install
npm run dev
```

Mở http://localhost:5173. Build bản production: `npm run build`.

## Tính năng MVP

- **Không gian 3D**: cổng tam quan, sân lát đá, chính điện mái chồng diêm cong vút, tượng Phật, lư hương, lầu chuông, hồ sen có cầu đá và cá koi, cây bồ đề, bụi tre, núi xa.
- **Di chuyển**: kéo để xoay, cuộn/chụm để phóng to, nhấp xuống đất để đi tới; nút điểm tham quan để camera bay tới.
- **Thắp nhang**: chọn 1, 3 hoặc 5 nén và tâm nguyện, có bài khấn mẫu theo ngày âm lịch. Nhang **cháy theo thời gian thực (20 phút)**, có khói, và vẫn còn khi tải lại trang (lưu localStorage).
- **Thỉnh chuông**: chày gỗ đánh vào chuông, chuông đung đưa, tiếng chuông ngân.
- **Tụng kinh**: Bát Nhã Tâm Kinh (phiên âm Hán Việt), chữ sáng theo nhịp mõ, chỉnh được tốc độ.
- **Ngày và đêm**: theo giờ thật hoặc chọn bình minh, ngày, hoàng hôn, đêm. Ban đêm có sao, trăng, đèn lồng và đom đóm. Hoa sen nở buổi sáng, khép lại khi chiều tối.
- **Âm lịch**: hiển thị ngày âm, năm can chi, ngày rằm, mùng một và các ngày lễ (Phật Đản, Vu Lan…).
- **Âm thanh** tổng hợp hoàn toàn bằng Web Audio: chuông, mõ, gió, chim hót ban ngày, dế kêu ban đêm. Không cần tệp âm thanh.

## Cấu trúc

```
src/
  App.tsx              Canvas 3D + lớp giao diện
  store.ts             trạng thái (zustand, lưu nhang/cài đặt vào localStorage)
  lib/
    world.ts           giờ trong ngày, hướng mặt trời (cập nhật mỗi khung hình)
    lunar.ts           đổi dương lịch → âm lịch
    audio.ts           âm thanh tổng hợp (Web Audio)
    hotspots.ts        các điểm tham quan và vị trí camera
    sutras.ts          kinh văn
  scene/
    Experience.tsx     bố cục toàn cảnh
    roof.ts, Roof.tsx  hình học mái cong
    Architecture.tsx   chính điện, tam quan, tường, cột, đèn lồng
    Altar.tsx          bàn thờ, tượng Phật, nến
    IncenseBurner.tsx  lư hương + nhang cháy
    Smoke.tsx          shader khói nhang
    LotusPond.tsx      mặt nước, sen, lá, cá koi, cầu đá
    BellTower.tsx      lầu chuông
    Nature.tsx         cây, tre, núi, đom đóm, đá
    Environment.tsx    bầu trời, ánh sáng, sương mù ngày/đêm
    CameraRig.tsx      camera quỹ đạo + bay tới điểm
  ui/                  màn hình chào, HUD, bảng thắp nhang, bảng tụng kinh
```

Mọi mô hình hiện được dựng bằng khối hình học trong code. Bước tiếp theo là thay bằng mô hình `.glb` làm trong Blender.
