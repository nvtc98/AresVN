// Chỉ khi mở như app (thêm vào màn hình chính): tắt zoom. Trên trình duyệt thường vẫn zoom được.
(() => {
  if (!window.matchMedia("(display-mode: standalone)").matches && !navigator.standalone) return;

  // Chặn chụm hai ngón và chạm đúp, vẫn cuộn được
  document.documentElement.style.touchAction = "pan-x pan-y";
  // iOS bỏ qua touch-action khi chụm, phải chặn thêm sự kiện này
  document.addEventListener("gesturestart", (e) => e.preventDefault());

  // Chặn iOS tự phóng to khi bấm vào ô nhập chữ
  const lock = () => {
    for (const meta of document.querySelectorAll('meta[name="viewport"]')) {
      if (!meta.content.includes("maximum-scale"))
        meta.content += ", maximum-scale=1, user-scalable=no";
    }
  };
  lock();
  // Next có thể thay thẻ meta khi chuyển trang
  new MutationObserver(lock).observe(document.head, { childList: true });
})();
