import "@fontsource/estedad/400.css";
import "@fontsource/estedad/500.css";
import "@fontsource/estedad/600.css";
import "@fontsource/estedad/700.css";
import "@fontsource/estedad/800.css";

import { auth } from "../../auth";
import Sidebar from "../components/Sidebar";
import "./globals.css";

// ======================================
// اطلاعات اصلی سایت
// ======================================
export const metadata = {
  title: {
    default: "سامانه نوبت‌دهی پزشک",
    template: "%s | سامانه نوبت‌دهی پزشک",
  },

  description:
    "سامانه مدیریت پزشکان، بیماران و نوبت‌های مطب",

  applicationName: "سامانه نوبت‌دهی پزشک",
};

// ======================================
// ساختار اصلی کل سامانه
// ======================================
export default async function RootLayout({
  children,
}) {
  // --------------------------------------
  // دریافت اطلاعات کاربر واردشده
  //
  // اگر کاربر وارد نشده باشد، مقدار Session خالی است.
  // --------------------------------------
  const session = await auth();

  return (
    <html lang="fa" dir="rtl">
      <body>
        <div className="min-h-screen bg-slate-100 md:flex">
          {/* منوی اصلی سامانه */}
          <Sidebar user={session?.user || null} />

          {/* محتوای همه صفحه‌ها */}
          <div className="min-w-0 flex-1">
            {children}
          </div>
        </div>
      </body>
    </html>
  );
}