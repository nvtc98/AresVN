# **AresVN Landing Page Project**

Live site: **https://aresvn.vercel.app/**

View the [demo here](https://www.youtube.com/watch?v=dQw4w9WgXcQ).

# **Moments Vote**

Trang vote độ buồn cười các cảnh stream. Danh sách đợt, cảnh và kết quả nằm trong Google Sheet "Moments Vote" (qua Apps Script).

| Trang | Link |
| --- | --- |
| Danh sách đợt | https://aresvn.vercel.app/vote |
| Vote một đợt | https://aresvn.vercel.app/vote/flash-moments |
| Bảng xếp hạng (chỉ admin) | https://aresvn.vercel.app/vote/flash-moments/results |
| Quản lý (admin) | https://aresvn.vercel.app/vote/admin |

- Kết quả vote chỉ admin xem: trang `/results` dùng mật khẩu đã đăng nhập ở `/vote/admin` trên cùng máy. Khách thấy các đợt đang mở và đã đóng (đợt đã đóng hiện mờ, không bấm được; nếu admin gán link video kết quả thì có nút “Xem kết quả”), không thấy đợt nháp. Ghi chú của cảnh cũng chỉ admin thấy, người vote chỉ thấy “Cảnh N”.
- Trang: `public/vote.html` (vote, xếp hạng, danh sách), `public/vote-admin.html` (quản lý), `public/vote-ui.css` (giao diện chung). Link ngắn nhờ rewrite trong `next.config.mjs`.
- Apps Script: `scripts/vote-apps-script.gs`. Dán vào Sheet > Tiện ích mở rộng > Apps Script, đổi `ADMIN_KEY`, rồi Triển khai > Quản lý bản triển khai > Phiên bản mới (URL `/exec` giữ nguyên). URL `/exec` nằm ở `SCRIPT_URL` trong hai file HTML.
- Sheet: tab **Rounds** (mỗi dòng một đợt), **Clips** (mỗi dòng một cảnh), **Votes** (từng phiếu), **Tong hop** (xếp hạng). Sửa trực tiếp trong Sheet cũng được; trang web thấy thay đổi sau tối đa 2 phút.

# **Tra cứu stream**

Tìm trong transcript (nhảy thẳng tới giây đó), trong mô tả video, hoặc cả hai: **https://aresvn.vercel.app/search** (`public/search.html`).

- Dữ liệu nằm trong một Google Sheet riêng, tìm bằng Apps Script `tra_cuu.gs`. Code script và công cụ đẩy dữ liệu (`sync_sheet.py`) ở repo `miscellaneous/ytk` (README mục 9). Repo đó tự đẩy transcript mới lên Sheet sau mỗi lần `ytk.py fetch`; bên này không phải làm gì.
- URL `/exec` của script đó nằm ở `SCRIPT_URL` trong `public/search.html`.

<!-- ![Magic Portfolio](https://demo.magic-portfolio.com/images/og/home.jpg) -->

# **Getting started**

Project requires Node.js v18.17+.

**1. Clone the repository**

```
git clone https://github.com/nvtc98/AresVN.git
```

**2. Install dependencies**

```
yarn
```

**3. Run dev server**

```
yarn dev
```

# **Documentation**

Lmao why we have :)

# **Features**

No features.

# **Authors**

Cuming soon?

# **License**

Not yet.

<!-- # **Deploy with Vercel**

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fonce-ui-system%2Fmagic-portfolio&project-name=portfolio&repository-name=portfolio&redirect-url=https%3A%2F%2Fgithub.com%2Fonce-ui-system%2Fmagic-portfolio&demo-title=Magic%20Portfolio&demo-description=Showcase%20your%20designers%20or%20developer%20portfolio&demo-url=https%3A%2F%2Fdemo.magic-portfolio.com&demo-image=%2F%2Fraw.githubusercontent.com%2Fonce-ui-system%2Fmagic-portfolio%2Fmain%2Fpublic%2Fimages%2Fog%2Fhome.jpg) -->
