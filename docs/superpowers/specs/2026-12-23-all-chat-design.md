# Cộng đồng (tên cũ: All Chat): trang mạng xã hội của AresVN

Trạng thái: đã duyệt và đã code ngày 23.12.2026. Cách mở trên Vercel: `docs/community-setup.md`.

## Thay đổi sau khi chủ site xem bản đầu

Các mục này thay cho phần tương ứng bên dưới.

- Tên trang là **Cộng đồng**, đường dẫn `/community`, `/community/<id>`. Code nằm trong thư mục `community`, biến môi trường bắt đầu bằng `COMMUNITY_`.
- Bỏ cột tên và bộ lọc theo thành viên, bỏ bảng `post_tags`. Gắn thẻ vẫn còn, chỉ là chữ có màu.
- Thêm **khách**: chỉ nhập tên là đăng được. Không cho trùng tên thành viên. Danh tính nằm trong cookie, đăng xuất là mất.
- Khách lập tài khoản mới rất dễ nên: giới hạn tần suất của khách tính theo IP (chỉ lưu mã băm, dọn sau một ngày), tối đa 10 khách mới/giờ mỗi mạng, cả nhóm khách tối đa 20 trong 50 hình mỗi ngày.
- Báo cáo của khách không làm bài tự ẩn, nhưng bài bị báo cáo vẫn hiện trong mục Bị báo cáo của admin.
- Bảng `hits` thay `image_uploads`, đếm mọi lượt đăng, nên xóa rồi đăng lại không lách được giới hạn.
- `COMMUNITY_GUESTS=off` để ngừng nhận khách.

## Mục tiêu

- Ai cũng xem được. Đăng nhập rồi thì đăng chữ + hình, bình luận, thả cảm xúc, gắn thẻ thành viên.
- Ai cũng đăng nhập được, bằng Discord hoặc Steam.
- Chạy trên Vercel, cùng repo với site.

Chưa làm ở bản đầu: tên + mật khẩu (nhưng dữ liệu đã chừa chỗ), video, tin nhắn riêng, theo dõi, thông báo.

## Giao diện

- Không card. Bài treo trên một trục dọc, nối tiếp trục mũi tên của mục Hành trình; mỗi đoạn trục mang màu người đăng.
- Ô đăng và bình luận mang hình dạng khung chat trong game: "Nói với tất cả:", nhấn `Y` để nói.
- Bài ngắn không hình hiện chữ rất lớn. Bài có hình thì hình chiếm hết bề ngang.
- Cảm xúc là chữ: GG, EAT!, Clutch, AFK, Disband. Mỗi người một cảm xúc mỗi bài.
- Thành viên đội có màu riêng. Người ngoài màu trắng xám kèm "từ Discord/Steam", để không ai giả làm thành viên chỉ bằng cách đặt trùng tên.
- Bấm tên thành viên để lọc bài của họ và bài gắn thẻ họ.

Đường dẫn: `/all-chat`, và `/all-chat/<id>` cho từng bài (để chia sẻ link, có ảnh xem trước).

## Hạ tầng: các hướng đã cân nhắc

1. **Neon Postgres + Vercel Blob (đề xuất).** Vercel Postgres đã ngừng; Vercel hiện cấp Postgres qua Marketplace, Neon là một trong các lựa chọn. Cài từ dashboard, biến môi trường tự thêm vào.
2. Supabase: gộp DB, lưu ảnh và đăng nhập, nhưng thêm một hệ thống phải quản lý, và Steam vẫn phải tự làm.
3. Dịch vụ đăng nhập thuê ngoài: nhanh với Discord, thêm một bên giữ dữ liệu người dùng.

## Dữ liệu

| Bảng | Cột chính |
|---|---|
| `users` | id, tên hiển thị, avatar, `player` (tên trong `players.ts`, để trống nếu là người ngoài), `trusted_at` (đã từng được duyệt), `banned_at` |
| `accounts` | user_id, `provider` (discord/steam, sau này password), `provider_id`, unique(provider, provider_id) |
| `sessions` | hash của token, user_id, hết hạn |
| `posts` | id, user_id, nội dung (tối đa 1000 ký tự), `state` (live/pending/hidden), `approved_at`, tạo lúc |
| `post_images` | post_id, url, rộng, cao, thứ tự (tối đa 4) |
| `image_uploads` | sổ ghi lượt tải hình, không mất khi xóa bài, vì lượt ghi Blob đã dùng thì không lấy lại được |
| `post_tags` | post_id, player |
| `comments` | post_id, user_id, nội dung (tối đa 300), `state`, `approved_at`, tạo lúc |
| `reactions` | khóa chính (post_id, user_id), loại |
| `reports` | người báo, bài hoặc bình luận, unique theo người |

`accounts` tách khỏi `users` để sau này thêm tên + mật khẩu, hoặc nối Discord và Steam vào cùng một người, mà không phải đổi bảng.

## Đăng nhập

- Discord: OAuth2, chỉ xin quyền `identify` (không lấy email).
- Steam: OpenID 2.0. Máy chủ phải hỏi lại Steam để xác thực phản hồi. Tên và avatar cần Steam Web API key.
- Phiên: token ngẫu nhiên trong cookie httpOnly, secure, sameSite=lax; DB chỉ giữ hash.
- Thành viên đội và admin được gán bằng ID Discord/Steam, không dựa vào tên. Danh sách nằm ở biến `ALLCHAT_MEMBERS`, `ALLCHAT_ADMINS`, đọc lại ở mỗi yêu cầu.

## Hình ảnh

- Trình duyệt thu nhỏ hình trước khi gửi (giới hạn body của Vercel Function là 4.5 MB).
- Máy chủ kiểm tra và nén lại thành WebP, cạnh dài tối đa 1600px. Việc này cũng xóa vị trí GPS trong ảnh.
- **Rủi ro chính:** gói Hobby có 1 GB và 2.000 lượt ghi Blob mỗi tháng; vượt mức là mất quyền dùng Blob cho tới 30 ngày. Vì ai cũng đăng được, web tự đặt trần 50 hình/ngày toàn site và 10 hình/ngày mỗi người. Tổng dung lượng hình dừng ở 800 MB, vì hình cũ vẫn chiếm chỗ. Chạm trần thì vẫn đăng chữ được.

## Chống phá

- Giới hạn mỗi người: 5 bài/giờ, 20 bình luận/10 phút.
- Bài chữ và bài có hình đều lên ngay, không cần duyệt (chủ site bỏ bước duyệt hình ngày 23.12.2026).
- 3 người khác nhau báo cáo thì tự ẩn, chờ admin. Admin đã cho hiện lại thì báo cáo không tự ẩn bài đó nữa.
- Admin: gỡ bài/bình luận, khóa tài khoản, danh sách bị báo cáo, ngay trên `/all-chat`.
- Người dùng tự xóa được bài của mình; hình trên Blob xóa theo.
- Nội dung luôn hiện dạng chữ thuần, không nhận HTML.

## Kiểm thử

Test tự động cho: quyền đăng/xóa/duyệt, giới hạn tần suất, trần hình, xác thực Steam và Discord (kể cả phản hồi giả), tự ẩn khi bị báo cáo. Kiểm tra trên trình duyệt ở desktop và mobile.

## Cần chủ site làm

Xem `docs/community-setup.md`.
