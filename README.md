# Angry Bird Game

Trò chơi Angry Bird chạy trực tiếp trên trình duyệt web, sử dụng thư viện vật lý **Matter.js**.

👉 **[Bấm vào đây để chơi trực tiếp trên trình duyệt](https://nhwtnam-hub.github.io/angry-bird-game/)**

## Cách chơi

Mở tệp `index.html` bằng trình duyệt web (nhấn đúp trực tiếp để chơi).

Tiến độ chơi (điểm cao, số sao, xu nâng cấp, trứng vàng và màn Sandbox tự tạo) được lưu tự động trong `localStorage` của trình duyệt.

## Cấu trúc thư mục

- `index.html` — Điểm khởi chạy trò chơi trên trình duyệt.
- `style.css` — Giao diện và HUD.
- `js/` — Mã nguồn xử lý logic, màn chơi, đồ họa và âm thanh (`config.js`, `levels.js`, `endless.js`, `editor.js`, `game.js`, `renderer.js`, `particles.js`, `audio.js`, `ui.js`).
- `lib/matter.min.js` — Thư viện vật lý Matter.js.
