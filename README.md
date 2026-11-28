# **AresVN Landing Page Project**

Live site: **https://aresvn.vercel.app/**

View the [demo here](https://www.youtube.com/watch?v=dQw4w9WgXcQ).

# **Moments Vote**

Trang vote độ buồn cười các cảnh stream (file `public/vote.html`, link ngắn nhờ rewrite trong `next.config.mjs`):

| Đợt | Vote | Bảng xếp hạng |
| --- | --- | --- |
| Flash Moments Rating #1 | https://aresvn.vercel.app/vote/flash-moments | https://aresvn.vercel.app/vote/flash-moments/ketqua |

- Thêm đợt mới: mở https://aresvn.vercel.app/vote, dán link YouTube có mốc thời gian (mỗi dòng một cảnh, tùy chọn thời lượng lặp như `10s` và ghi chú), bấm **Tạo link vote**. Màn này đưa ra đoạn code để thêm vào `ROUNDS` trong `public/vote.html`; deploy xong là có link `/vote/<tên-đợt>`.
- Không muốn deploy thì dùng luôn link dài `#v=...` mà màn tạo đợt đưa ra (bảng xếp hạng: đổi `#v=` thành `#kq=`).
- Kết quả gửi vào Google Sheet "Moments Vote" qua Apps Script (`SCRIPT_URL` trong `public/vote.html`). Tab **Votes** lưu từng lựa chọn, tab **Tong hop** tính điểm trung bình theo đợt.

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
