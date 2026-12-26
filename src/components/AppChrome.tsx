"use client";

import { usePathname } from "next/navigation";
import { Flex } from "@once-ui-system/core";
import { WheelNav } from "@/components/WheelNav";
import { DynamicBackground } from "@/components/DynamicBackground";
import { ConditionalFooter } from "@/components/ConditionalFooter";
import { RouteGuard } from "@/components/RouteGuard";

// Các route hiển thị "trần" - chỉ có menu nổi, không background hay footer.
// Thêm route vào đây (vd: "/special") để ẩn chrome.
const FULLSCREEN_ROUTES: string[] = ["/chronicle", "/acu"];

export function AppChrome({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? "";
  const isFullscreen = FULLSCREEN_ROUTES.some(
    (route) => pathname === route || pathname.startsWith(`${route}/`),
  );

  if (isFullscreen) {
    // Trang độc lập: chiếm toàn màn hình, vẫn giữ RouteGuard để kiểm soát truy cập.
    return (
      <>
        <WheelNav floating />
        <Flex
          fillWidth
          style={{ minHeight: "100vh" }}
          horizontal="center"
          vertical="center"
        >
          <RouteGuard>{children}</RouteGuard>
        </Flex>
      </>
    );
  }

  return (
    <>
      <DynamicBackground />
      <WheelNav />
      {/* clip: các khối tràn viền rộng 100vw, tính cả thanh cuộn */}
      <Flex
        zIndex={0}
        fillWidth
        padding="l"
        horizontal="center"
        flex={1}
        style={{ overflowX: "clip" }}
      >
        <Flex horizontal="center" fillWidth minHeight="0">
          <RouteGuard>{children}</RouteGuard>
        </Flex>
      </Flex>
      <ConditionalFooter />
    </>
  );
}
