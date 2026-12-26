# Angry Bird Game + Google Antigravity AI Studio

Trò chơi Angry Bird vật lý 2D (**Matter.js**) chạy trực tiếp trên trình duyệt web, tích hợp **Antigravity AI Studio** dựa trên [Google Antigravity Python SDK](https://github.com/google-antigravity/antigravity-sdk-python).

👉 **[Bấm vào đây để chơi trực tiếp trên trình duyệt](https://nhwtnam-hub.github.io/angry-bird-game/)**

## Tính năng nổi bật

- **8 màn chiến dịch + Chế độ Tháp Vô Tận (Endless) + Sandbox tự tạo màn.**
- **7 loài chim** (Đỏ, Xanh, Vàng, Đen, Trắng, Boomerang, Khổng Lồ), **6 phép bổ trợ** (Mưa Vịt Vàng, Đóng Băng, Ớt Nổ, Tia Laser, Khổng Lồ, **Đại Bàng Huyền Thoại**), Thanh Hủy Diệt, Xưởng Nâng Cấp Xu Vàng và nhạc nền Web Audio.
- **Antigravity AI Studio (phím `A` hoặc nút `AI` trên HUD):**
  - **Chiến Thuật Gia & AI Tự Bắn (`Tactician Agent`):** Quét chiến trường, mô phỏng quỹ đạo đạn đạo, hiển thị luồng suy nghĩ (`thoughts`), vẽ đường ngắm gợi ý màu xanh ngọc và tự động kéo ná bắn + kích hoạt kỹ năng giữa không trung.
  - **Kiến Trúc Sư Sinh Màn (`Architect Agent`):** Nhập mô tả bằng tiếng Việt để AI dựng ngay màn chơi mới chuẩn cấu trúc (Structured Output).
  - **Bình Luận Viên AI Trực Tiếp (`Shoutcaster`):** Bình luận vui nhộn theo từng tình huống (Combo, Vua Heo nổi giận, Đại Bàng, bắn hụt).

## Chạy nhanh

### 1. Chơi trực tiếp trên trình duyệt (Offline / GitHub Pages)
Mở tệp `index.html` bằng trình duyệt web. Khi không bật server Python, **Antigravity AI Studio** tự động dùng **Local Engine** (không cần API key).

### 2. Chạy kèm Google Antigravity SDK Bridge (Python)
Để kết nối trực tiếp với các Agent của **Google Antigravity SDK** (Gemini):

```bash
pip install -r server/requirements.txt
# Lấy API key tại: https://aistudio.google.com/app/api-keys
set GEMINI_API_KEY=your_api_key_here
python server/antigravity_bridge.py
```

Sau đó mở `http://127.0.0.1:8787/` trên trình duyệt — nút **AI** sẽ tự động chuyển sang trạng thái kết nối **Google Antigravity SDK** (`🟢`).

## Cấu trúc thư mục

- `index.html`, `style.css` — Giao diện trò chơi, HUD và bảng Antigravity AI Studio.
- `js/` — Mã nguồn game (`config.js`, `levels.js`, `endless.js`, `editor.js`, `antigravity.js`, `game.js`, `renderer.js`, `particles.js`, `audio.js`, `ui.js`).
- `server/antigravity_bridge.py` — Cầu nối Python sử dụng `google-antigravity` (`Agent`, `LocalAgentConfig`, `ToolContext`, `policy`, Pydantic `response_schema`, streaming `response.thoughts`).
- `lib/matter.min.js` — Thư viện vật lý Matter.js đóng gói offline.
