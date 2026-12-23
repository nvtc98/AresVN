// Chạy lại nhiều lần vẫn an toàn. Khóa ở đầu để hai máy chủ khởi động cùng lúc không giẫm nhau.
export const SCHEMA = [
  `select pg_advisory_xact_lock(712025)`,
  `create table if not exists users (
    id text primary key,
    name text not null,
    avatar text,
    player text,
    trusted_at timestamptz,
    banned_at timestamptz,
    created_at timestamptz not null default now()
  )`,
  `create table if not exists accounts (
    provider text not null,
    provider_id text not null,
    user_id text not null references users(id) on delete cascade,
    created_at timestamptz not null default now(),
    primary key (provider, provider_id)
  )`,
  `create index if not exists accounts_user on accounts(user_id)`,
  `create table if not exists sessions (
    token_hash text primary key,
    user_id text not null references users(id) on delete cascade,
    expires_at timestamptz not null
  )`,
  `create table if not exists posts (
    id text primary key,
    seq bigint generated always as identity unique,
    user_id text not null references users(id) on delete cascade,
    body text not null,
    state text not null default 'live' check (state in ('live','pending','hidden')),
    approved_at timestamptz,
    created_at timestamptz not null default now()
  )`,
  `create index if not exists posts_user on posts(user_id)`,
  `create table if not exists post_images (
    post_id text not null references posts(id) on delete cascade,
    ord int not null,
    url text not null,
    w int not null,
    h int not null,
    bytes int not null,
    primary key (post_id, ord)
  )`,
  // Sổ đếm lượt để giới hạn tần suất. Không xóa theo bài, nên xóa rồi đăng lại không lách được.
  // actor là id người dùng, riêng khách là mã băm của IP. Dòng cũ hơn một ngày bị dọn.
  `create table if not exists hits (
    id bigint generated always as identity primary key,
    actor text not null,
    kind text not null check (kind in ('post','comment','image','guest')),
    created_at timestamptz not null default now()
  )`,
  `create index if not exists hits_kind on hits(kind, created_at)`,
  `create table if not exists comments (
    id text primary key,
    seq bigint generated always as identity unique,
    post_id text not null references posts(id) on delete cascade,
    user_id text not null references users(id) on delete cascade,
    body text not null,
    state text not null default 'live' check (state in ('live','hidden')),
    approved_at timestamptz,
    created_at timestamptz not null default now()
  )`,
  `create index if not exists comments_post on comments(post_id, seq)`,
  `create table if not exists reactions (
    post_id text not null references posts(id) on delete cascade,
    user_id text not null references users(id) on delete cascade,
    kind text not null,
    primary key (post_id, user_id)
  )`,
  `create table if not exists reports (
    kind text not null check (kind in ('post','comment')),
    target_id text not null,
    user_id text not null references users(id) on delete cascade,
    created_at timestamptz not null default now(),
    primary key (kind, target_id, user_id)
  )`,
  // Đã bỏ bước duyệt hình: cho hiện những bài còn đang chờ từ trước.
  `update posts set state = 'live' where state = 'pending'`,
];
