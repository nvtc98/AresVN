/**
 * MOMENTS VOTE - Google Apps Script
 * Luu cac dot vote, danh sach canh va ket qua vao chinh Google Sheet nay.
 *
 * CAP NHAT CODE (da co ban trien khai truoc do):
 * 1. Mo Sheet > Tien ich mo rong (Extensions) > Apps Script.
 * 2. Xoa het code cu, dan toan bo file nay vao.
 * 3. Doi ADMIN_KEY ben duoi thanh mat khau rieng cua ban. Bam Luu.
 * 4. Trien khai (Deploy) > Quan ly ban trien khai (Manage deployments) > but chi (Edit)
 *    > Phien ban (Version): "Phien ban moi" (New version) > Trien khai.
 *    URL /exec giu nguyen, khong can sua trang web.
 *
 * CAC TAB TRONG SHEET (tu tao khi can):
 * - Rounds   : moi dong 1 dot vote. Slug = duong dan /vote/<slug>.
 *              Trang thai: "Nhap" (chua ai vao duoc), "Dang mo", "Da dong" (chi xem ket qua).
 *              Video ket qua: link hien o nut "Xem ket qua" cua dot da dong (de trong cung duoc).
 * - Clips    : moi dong 1 canh. Sua link / thu tu / giay lap / ghi chu truc tiep o day cung duoc.
 *              Ma canh de trong thi he thong tu dung ma theo link.
 * - Votes    : moi dong 1 lua chon cua 1 nguoi cho 1 canh. Khong nen sua tay.
 * - Tong hop : bang xep hang moi dot (tu cap nhat; menu "Moments Vote" de cap nhat ngay).
 *
 * KET QUA CHI ADMIN XEM: trang /vote/<dot>/results can mat khau admin (dang nhap o /vote/admin).
 */

// Mat khau vao trang admin (/vote/admin). PHAI doi truoc khi dung.
const ADMIN_KEY = "doi-mat-khau-nay";

const T_ROUNDS = "Rounds";
const T_CLIPS = "Clips";
const T_VOTES = "Votes";
const T_SUMMARY = "Tong hop";
const ROUND_HEAD = ["Slug", "Mã đợt", "Tên đợt", "Trạng thái", "Ngày tạo", "Video kết quả"];
const CLIP_HEAD = ["Slug", "Thứ tự", "Mã cảnh", "Link", "Giây lặp", "Ghi chú"];
const VOTE_HEAD = [
  "Thời gian", "Mã đợt", "Tên đợt", "Người vote", "Mã người vote", "Cảnh",
  "Ghi chú", "Link", "Điểm (1-5)", "Emoji", "Mã cảnh", "Mã lượt gửi",
];
const STATUS_LABEL = { draft: "Nháp", open: "Đang mở", closed: "Đã đóng" };
const EMOJI = ["😐", "🙂", "😄", "😆", "🤣"];
const RESERVED = ["admin", "results", "ketqua"];

// Dot dau tien, tu dua vao Sheet o lan chay dau (neu tab Rounds con trong)
const SEED = {
  slug: "flash-moments",
  r: "20261129-fm01",
  title: "Flash Moments Rating #1",
  status: "open",
  clips: [
    ["https://www.youtube.com/live/7ms30aeNgCQ?t=2115", 10],
    ["https://www.youtube.com/live/Xx1Iw1RLg2Y?t=3588", 10],
    ["https://www.youtube.com/live/Xx1Iw1RLg2Y?t=6065", 10],
    ["https://www.youtube.com/live/O3XTwAjXF0w?t=1250", 10],
    ["https://www.youtube.com/live/c8q1jVHhyrQ?t=3174", 10],
    ["https://youtu.be/uMWf36914L4?t=7150", 10],
    ["https://youtube.com/watch?t=200&v=F_-GrLn9YLg", 10],
    ["https://www.youtube.com/live/TrBvdxouSKA?t=1662", 10],
  ],
};

// ================= Cong vao =================

function doGet(e) {
  const p = (e && e.parameter) || {};
  try {
    seedOnce();
    switch (p.action) {
      case "rounds":
        return json({ ok: true, rounds: publicRounds() });
      case "round": {
        const R = findRound(p.slug);
        if (!R || R.status === "draft") return json({ ok: false, error: "not_found" });
        return json({ ok: true, round: publicRound(R) });
      }
      case "results":
        return json({ ok: false, error: "admin_only" }); // ket qua chi admin xem (POST admin.results)
      case "check":
        return json({ ok: true, found: hasSubmission(p.sid) });
    }
    return json({ ok: false, error: "unknown_action" });
  } catch (err) {
    return json({ ok: false, error: errText(err) });
  }
}

function doPost(e) {
  let d;
  try {
    d = JSON.parse(e.postData.contents);
  } catch (x) {
    return json({ ok: false, error: "bad_json" });
  }
  try {
    seedOnce();
    const a = String(d.action || "vote");
    if (a === "vote") return json(vote(d));
    if (a.indexOf("admin.") === 0) {
      if (!ADMIN_KEY || ADMIN_KEY === "doi-mat-khau-nay") return json({ ok: false, error: "set_key" });
      if (String(d.key || "") !== ADMIN_KEY) return json({ ok: false, error: "wrong_key" });
      if (a === "admin.list") return json({ ok: true, rounds: adminRounds() });
      if (a === "admin.results") return json(results(d.slug));
      if (a === "admin.save") return json(adminSave(d.round || {}));
      if (a === "admin.delete") return json(adminDelete(d.slug));
    }
    return json({ ok: false, error: "unknown_action" });
  } catch (err) {
    return json({ ok: false, error: errText(err) });
  }
}

// Menu trong Sheet
function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu("Moments Vote")
    .addItem("Cập nhật Tổng hợp", "writeSummary")
    .addToUi();
}

// Sua tay trong Sheet -> bo cache de trang web thay ngay
function onEdit() {
  try {
    dropCache();
  } catch (e) {}
}

// ================= Doc du lieu =================

function loadData() {
  const cache = CacheService.getScriptCache();
  const hit = cache.get("data");
  if (hit) return JSON.parse(hit);

  const rounds = body(tab(T_ROUNDS, ROUND_HEAD), ROUND_HEAD.length)
    .filter((r) => normSlug(r[0]))
    .map((r) => ({
      slug: normSlug(r[0]),
      r: String(r[1]).trim() || normSlug(r[0]),
      title: String(r[2]).trim() || normSlug(r[0]),
      status: statusCode(r[3]),
      created: fmtDate(r[4]),
      video: videoUrl(r[5]),
    }));

  const clips = {};
  body(tab(T_CLIPS, CLIP_HEAD), CLIP_HEAD.length).forEach((row, k) => {
    const slug = normSlug(row[0]);
    const p = parseYt(row[3]);
    if (!slug || !p) return;
    (clips[slug] = clips[slug] || []).push({
      order: Number(row[1]) || 9999,
      row: k,
      id: String(row[2]).trim() || p.v + "_" + p.s,
      v: p.v,
      s: p.s,
      d: Math.max(0, Math.round(Number(row[4]) || 0)),
      note: String(row[5] == null ? "" : row[5]).trim(),
    });
  });

  const data = {
    rounds: rounds.map((R) => {
      const seen = {};
      R.clips = (clips[R.slug] || [])
        .sort((a, b) => a.order - b.order || a.row - b.row)
        .map((c) => {
          let id = c.id;
          for (let n = 2; seen[id]; n++) id = c.id + "-" + n; // trung ma trong 1 dot
          seen[id] = 1;
          return { id, v: c.v, s: c.s, d: c.d, note: c.note };
        });
      return R;
    }),
  };
  try {
    cache.put("data", JSON.stringify(data), 120);
  } catch (x) {}
  return data;
}

function findRound(slug) {
  const s = normSlug(slug);
  if (!s) return null;
  return loadData().rounds.find((R) => R.slug === s) || null;
}

// Gom phieu theo ma dot. Moi (nguoi vote, canh) chi tinh lan gui moi nhat.
function voteAgg() {
  const cache = CacheService.getScriptCache();
  const hit = cache.get("votes");
  if (hit) return JSON.parse(hit);

  const by = {};
  body(tab(T_VOTES, VOTE_HEAD), VOTE_HEAD.length).forEach((r) => {
    const rid = String(r[1]).trim();
    const voter = String(r[4]);
    const score = Number(r[8]);
    if (!rid || !(score >= 1 && score <= 5)) return;
    const a = by[rid] || (by[rid] = { voters: {}, latest: {} });
    a.voters[voter] = 1;
    const cid = String(r[10] || "").trim() || "#" + r[5]; // dong cu chua co ma canh
    a.latest[voter + "|" + cid] = { cid, score };
  });

  const out = {};
  Object.keys(by).forEach((rid) => {
    const a = by[rid];
    const stats = {};
    Object.keys(a.latest).forEach((k) => {
      const v = a.latest[k];
      const s = stats[v.cid] || (stats[v.cid] = { sum: 0, n: 0, dist: [0, 0, 0, 0, 0] });
      s.sum += v.score;
      s.n++;
      s.dist[v.score - 1]++;
    });
    Object.keys(stats).forEach((cid) => {
      const s = stats[cid];
      stats[cid] = { avg: Math.round((s.sum / s.n) * 100) / 100, n: s.n, dist: s.dist };
    });
    out[rid] = { voters: Object.keys(a.voters).length, stats };
  });
  try {
    cache.put("votes", JSON.stringify(out), 30);
  } catch (x) {}
  return out;
}

function clipStats(R, agg) {
  const a = agg[R.r] || { voters: 0, stats: {} };
  return {
    voters: a.voters,
    clips: R.clips.map((c, i) => {
      const s = a.stats[c.id] || a.stats["#" + (i + 1)] || null;
      return { id: c.id, avg: s ? s.avg : 0, n: s ? s.n : 0, dist: s ? s.dist : [0, 0, 0, 0, 0] };
    }),
  };
}

// Danh sach cong khai: dot Dang mo truoc, roi dot Da dong (trang web hien mo, khong bam duoc).
// Khong co dot Nhap, khong lo so nguoi vote / ket qua.
function publicRounds() {
  return loadData()
    .rounds.filter((R) => R.status !== "draft")
    .map((R) => ({ slug: R.slug, title: R.title, status: R.status, created: R.created, clips: R.clips.length, video: publicVideo(R) }))
    .sort((a, b) => (b.status === "open") - (a.status === "open") || String(b.created).localeCompare(String(a.created)));
}

// Video ket qua chi cong khai khi dot da dong
function publicVideo(R) {
  return R.status === "closed" ? R.video || "" : "";
}

// Mot dot cho nguoi vote: bo ghi chu (chi admin thay)
function publicRound(R) {
  return Object.assign({}, R, { video: publicVideo(R), clips: R.clips.map((c) => ({ id: c.id, v: c.v, s: c.s, d: c.d })) });
}

// Chi goi tu admin.results (da kiem mat khau)
function results(slug) {
  const R = findRound(slug);
  if (!R) return { ok: false, error: "not_found" };
  maybeSummary();
  const s = clipStats(R, voteAgg());
  return { ok: true, round: R, voters: s.voters, clips: s.clips };
}

function hasSubmission(sid) {
  sid = String(sid || "").trim();
  if (!sid) return false;
  const sh = tab(T_VOTES, VOTE_HEAD);
  const last = sh.getLastRow();
  if (last < 2) return false;
  return sh
    .getRange(2, 12, last - 1, 1)
    .getValues()
    .some((r) => String(r[0]) === sid);
}

// ================= Ghi phieu =================

function vote(d) {
  let R = d.slug ? findRound(d.slug) : null;
  // Trang cu gui { round: <ma dot>, votes: [{ i, score }] }
  if (!R && d.round) R = loadData().rounds.find((x) => x.r === String(d.round)) || null;
  if (!R || R.status === "draft") return { ok: false, error: "not_found" };
  if (R.status !== "open") return { ok: false, error: "closed" };

  const byId = {};
  R.clips.forEach((c, i) => (byId[c.id] = { c, i }));
  const sid = clean(d.sid, 40);
  const list = Array.isArray(d.votes) ? d.votes.slice(0, 200) : [];

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) return { ok: false, error: "busy" };
  try {
    if (sid && hasSubmission(sid)) return { ok: true, dup: true }; // gui lai lan 2: bo qua
    const now = new Date();
    const rows = [];
    list.forEach((v) => {
      const hit = v.id != null ? byId[String(v.id)] : R.clips[Number(v.i) - 1] ? { c: R.clips[Number(v.i) - 1], i: Number(v.i) - 1 } : null;
      const score = Math.round(Number(v.score));
      if (!hit || !(score >= 1 && score <= 5)) return;
      rows.push([
        now, R.r, R.title, clean(d.name, 40), clean(d.voter, 40), hit.i + 1,
        clean(hit.c.note, 100), clipUrl(hit.c), score, EMOJI[score - 1], hit.c.id, sid,
      ]);
    });
    if (!rows.length) return { ok: false, error: "empty" };
    const sh = tab(T_VOTES, VOTE_HEAD);
    sh.getRange(sh.getLastRow() + 1, 1, rows.length, VOTE_HEAD.length).setValues(rows);
    SpreadsheetApp.flush();
    CacheService.getScriptCache().remove("votes");
    PropertiesService.getScriptProperties().setProperty("dirty", "1");
    return { ok: true, saved: rows.length };
  } finally {
    lock.releaseLock();
  }
}

// ================= Admin =================

function adminRounds() {
  maybeSummary();
  const agg = voteAgg();
  return loadData().rounds.map((R) => {
    const s = clipStats(R, agg);
    const stats = {};
    s.clips.forEach((c) => (stats[c.id] = { avg: c.avg, n: c.n }));
    return Object.assign({}, R, { voters: s.voters, stats });
  });
}

function adminSave(inp) {
  const slug = normSlug(inp.slug);
  if (!/^[a-z0-9][a-z0-9-]{0,39}$/.test(slug) || RESERVED.indexOf(slug) >= 0) return { ok: false, error: "bad_slug" };
  const title = String(inp.title || "").trim().slice(0, 100);
  if (!title) return { ok: false, error: "no_title" };
  const status = STATUS_LABEL[inp.status] ? inp.status : "draft";

  const video = videoUrl(inp.video);
  if (String(inp.video || "").trim() && !video) return { ok: false, error: "bad_video" };

  const clipsIn = Array.isArray(inp.clips) ? inp.clips.slice(0, 200) : [];
  const clips = [];
  const seen = {};
  for (let i = 0; i < clipsIn.length; i++) {
    const c = clipsIn[i] || {};
    const v = String(c.v || "");
    if (!/^[\w-]{11}$/.test(v)) return { ok: false, error: "bad_clip", index: i };
    let id = String(c.id || "").replace(/[^\w-]/g, "").slice(0, 24) || newId();
    while (seen[id]) id = newId();
    seen[id] = 1;
    clips.push({
      id,
      v,
      s: Math.max(0, Math.round(Number(c.s) || 0)),
      d: Math.min(3600, Math.max(0, Math.round(Number(c.d) || 0))),
      note: String(c.note || "").trim().slice(0, 100),
    });
  }

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) return { ok: false, error: "busy" };
  try {
    const rsh = tab(T_ROUNDS, ROUND_HEAD);
    const rrows = body(rsh, ROUND_HEAD.length);
    const oldSlug = normSlug(inp.oldSlug);
    const iOld = oldSlug ? rrows.findIndex((r) => normSlug(r[0]) === oldSlug) : -1;
    const iNew = rrows.findIndex((r) => normSlug(r[0]) === slug);
    if (oldSlug && iOld < 0) return { ok: false, error: "not_found" };
    if (iNew >= 0 && iNew !== iOld) return { ok: false, error: "slug_taken" };

    const row = [slug, "", clean(title, 100), STATUS_LABEL[status], new Date(), video];
    if (iOld >= 0) {
      row[1] = String(rrows[iOld][1]).trim() || oldSlug; // giu ma dot -> giu phieu cu
      row[4] = rrows[iOld][4] || new Date();
      if (inp.video === undefined) row[5] = rrows[iOld][5]; // trang admin ban cu: giu link dang co
      rrows[iOld] = row;
    } else {
      row[1] = newRoundId();
      rrows.push(row);
    }
    writeBody(rsh, ROUND_HEAD.length, rrows);

    const csh = tab(T_CLIPS, CLIP_HEAD);
    const crows = body(csh, CLIP_HEAD.length).filter((r) => {
      const s = normSlug(r[0]);
      return s && s !== slug && s !== oldSlug;
    });
    clips.forEach((c, i) => crows.push([slug, i + 1, c.id, clipUrl(c), c.d || "", clean(c.note, 100)]));
    writeBody(csh, CLIP_HEAD.length, crows);
    SpreadsheetApp.flush();
    dropCache();
  } finally {
    lock.releaseLock();
  }
  return { ok: true, round: findRound(slug) };
}

function adminDelete(slug) {
  slug = normSlug(slug);
  if (!slug) return { ok: false, error: "not_found" };
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) return { ok: false, error: "busy" };
  try {
    const rsh = tab(T_ROUNDS, ROUND_HEAD);
    const rrows = body(rsh, ROUND_HEAD.length);
    const keep = rrows.filter((r) => normSlug(r[0]) !== slug);
    if (keep.length === rrows.length) return { ok: false, error: "not_found" };
    writeBody(rsh, ROUND_HEAD.length, keep);
    const csh = tab(T_CLIPS, CLIP_HEAD);
    writeBody(csh, CLIP_HEAD.length, body(csh, CLIP_HEAD.length).filter((r) => normSlug(r[0]) !== slug));
    SpreadsheetApp.flush();
    dropCache();
  } finally {
    lock.releaseLock();
  }
  return { ok: true }; // phieu trong tab Votes van giu nguyen
}

// ================= Tong hop =================

// Cap nhat tab "Tong hop" toi da 1 lan / 60 giay khi co phieu moi
function maybeSummary() {
  const props = PropertiesService.getScriptProperties();
  const cache = CacheService.getScriptCache();
  if (!props.getProperty("dirty") || cache.get("sumAt")) return;
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(2000)) return;
  try {
    props.deleteProperty("dirty");
    cache.put("sumAt", "1", 60);
    writeSummary();
  } catch (e) {
  } finally {
    lock.releaseLock();
  }
}

function writeSummary() {
  CacheService.getScriptCache().remove("votes");
  const agg = voteAgg();
  const head = ["Slug", "Tên đợt", "Hạng", "Thứ tự", "Ghi chú", "Link", "Điểm TB", "Số vote"].concat(EMOJI);
  const out = [head];
  loadData().rounds.forEach((R) => {
    const s = clipStats(R, agg);
    s.clips
      .map((x, i) => ({ x, i, c: R.clips[i] }))
      .filter((o) => o.x.n)
      .sort((a, b) => b.x.avg - a.x.avg || b.x.n - a.x.n || a.i - b.i)
      .forEach((o, k) => out.push([R.slug, R.title, k + 1, o.i + 1, o.c.note, clipUrl(o.c), o.x.avg, o.x.n].concat(o.x.dist)));
  });
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sh = ss.getSheetByName(T_SUMMARY) || ss.insertSheet(T_SUMMARY);
  sh.clearContents();
  sh.getRange(1, 1, out.length, head.length).setValues(out);
  sh.getRange(1, 1, 1, head.length).setFontWeight("bold");
  sh.setFrozenRows(1);
}

// ================= Khoi tao =================

function seedOnce() {
  const props = PropertiesService.getScriptProperties();
  if (props.getProperty("seeded")) return;
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return;
  try {
    if (props.getProperty("seeded")) return;
    const rsh = tab(T_ROUNDS, ROUND_HEAD);
    const csh = tab(T_CLIPS, CLIP_HEAD);
    tab(T_VOTES, VOTE_HEAD);
    if (rsh.getLastRow() < 2 && SEED) {
      rsh.getRange(2, 1, 1, ROUND_HEAD.length).setValues([
        [SEED.slug, SEED.r, SEED.title, STATUS_LABEL[SEED.status], new Date(), ""],
      ]);
      const rows = SEED.clips.map((x, i) => {
        const p = parseYt(x[0]);
        return [SEED.slug, i + 1, newId(), clipUrl(p), x[1] || "", x[2] || ""];
      });
      csh.getRange(csh.getLastRow() + 1, 1, rows.length, CLIP_HEAD.length).setValues(rows);
    }
    // O "Trang thai" thanh danh sach chon
    rsh
      .getRange("D2:D")
      .setDataValidation(
        SpreadsheetApp.newDataValidation()
          .requireValueInList([STATUS_LABEL.draft, STATUS_LABEL.open, STATUS_LABEL.closed], true)
          .build()
      );
    SpreadsheetApp.flush();
    props.setProperty("seeded", "1");
    dropCache();
  } finally {
    lock.releaseLock();
  }
}

// ================= Tien ich =================

function tab(name, head) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sh = ss.getSheetByName(name) || ss.insertSheet(name);
  const cur = sh.getLastRow() ? sh.getRange(1, 1, 1, head.length).getValues()[0] : [];
  if (cur.join("|") !== head.join("|")) {
    sh.getRange(1, 1, 1, head.length).setValues([head]).setFontWeight("bold");
    sh.setFrozenRows(1);
  }
  return sh;
}

function body(sh, n) {
  const last = sh.getLastRow();
  return last < 2 ? [] : sh.getRange(2, 1, last - 1, n).getValues();
}

function writeBody(sh, n, rows) {
  const last = sh.getLastRow();
  if (last > 1) sh.getRange(2, 1, last - 1, n).clearContent();
  if (rows.length) sh.getRange(2, 1, rows.length, n).setValues(rows);
}

function dropCache() {
  CacheService.getScriptCache().removeAll(["data", "votes"]);
}

function parseT(t) {
  if (!t) return 0;
  t = String(t).trim();
  if (/^\d+s?$/.test(t)) return parseInt(t, 10);
  const m = t.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/);
  return m ? (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0) : 0;
}

function parseYt(link) {
  const s = String(link || "").trim();
  const m = s.match(/(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:live\/|shorts\/|embed\/|v\/|watch\?(?:[^#]*&)?v=))([\w-]{11})/);
  if (!m) return null;
  const t = (s.match(/[?&#](?:t|start)=([^&#]+)/) || [])[1];
  return { v: m[1], s: parseT(t) };
}

function clipUrl(c) {
  return "https://youtu.be/" + c.v + "?t=" + (c.s || 0);
}

function statusCode(v) {
  const s = String(v == null ? "" : v).trim().toLowerCase();
  if (!s) return "open";
  for (const k in STATUS_LABEL) if (s === k || s === STATUS_LABEL[k].toLowerCase()) return k;
  return "draft";
}

function normSlug(s) {
  return String(s == null ? "" : s).trim().toLowerCase();
}

function fmtDate(v) {
  if (v instanceof Date) return Utilities.formatDate(v, Session.getScriptTimeZone(), "yyyy-MM-dd HH:mm");
  return String(v == null ? "" : v);
}

function newId() {
  return "c" + Utilities.getUuid().replace(/-/g, "").slice(0, 7);
}

function newRoundId() {
  const day = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyyMMdd");
  return day + "-" + Utilities.getUuid().replace(/-/g, "").slice(0, 4);
}

// Chan cong thuc trong o (vd ten bat dau bang "="), cat do dai
function clean(v, max) {
  let s = String(v == null ? "" : v).slice(0, max);
  if (/^[=+\-@]/.test(s)) s = "'" + s;
  return s;
}

// Chi nhan link http(s), con lai coi nhu khong co
function videoUrl(v) {
  const s = String(v == null ? "" : v).trim();
  return s.length <= 500 && /^https?:\/\/[^\s"'<>]+$/i.test(s) ? s : "";
}

function errText(err) {
  return String((err && err.message) || err);
}

function json(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
