# Mở trang Cộng đồng trên Vercel

Chưa làm bước 1 thì site vẫn deploy được, trang `/community` chỉ hiện "Trang cộng đồng chưa mở".
Đừng gửi mã bí mật qua chat hay commit vào repo.

## 1. Database và kho hình (bắt buộc)

Trong project trên Vercel, mở **Storage**:

1. Thêm **Neon** (Postgres). Biến `DATABASE_URL` tự có. Bảng tự tạo ở lần mở trang đầu tiên.
2. Tạo một **Blob** store, chọn quyền truy cập **public**, nối vào project.

Chỉ bật cho Production. Đừng bật cho Development, không thì đăng thử trên máy sẽ vào dữ liệu thật.

Redeploy là trang mở, và khách đã đăng được bằng tên. Discord và Steam thêm sau lúc nào cũng được.

## 2. Discord

1. Mở https://discord.com/developers/applications, bấm New Application, đặt tên AresVN.
2. Vào mục OAuth2, thêm Redirect: `https://TEN-MIEN/api/community/auth/discord/callback`
   (đúng tên miền người xem dùng, có hay không có `www` là hai địa chỉ khác nhau).
3. Chép Client ID và Client Secret.

## 3. Steam

Mở https://steamcommunity.com/dev/apikey, điền tên miền, chép key.

## 4. Biến môi trường

Project Settings, Environment Variables, môi trường Production:

| Tên | Giá trị |
|---|---|
| `DISCORD_CLIENT_ID` | từ Discord |
| `DISCORD_CLIENT_SECRET` | từ Discord |
| `STEAM_API_KEY` | từ Steam |
| `COMMUNITY_ADMINS` | ID admin, cách nhau bằng dấu phẩy: `discord:123,steam:7656...` |
| `COMMUNITY_MEMBERS` | ID thành viên: `discord:123=h1enle,steam:7656...=D O R M` |
| `COMMUNITY_GUESTS` | để trống; đặt `off` khi muốn ngừng nhận khách |

Nút Discord/Steam tự hiện khi đã có mã. Tên thành viên phải viết đúng như trong `src/data/players.ts`.
Admin phải dùng Discord hoặc Steam, khách không làm admin được.

Cách lấy ID: đăng nhập trên trang rồi mở `/api/community/me`, chép dòng trong `accounts`.
Đổi biến môi trường xong phải **Redeploy** mới có hiệu lực.

## Thử trên máy

`npm run dev`, không cần cài gì thêm. Dữ liệu nằm ở `.data/`, hình ở `public/uploads-dev/`, đều không lên git.
Vào bằng tên như khách, hoặc giả làm thành viên: `/api/community/auth/dev?as=h1enle` (admin), `as=Hyle`, `as=DORM`, `as=env1`.
