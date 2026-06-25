"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { logout } from "../app/login/actions";

// ======================================
// آیتم‌های منوی مدیر سامانه
// ======================================
const adminNavigationItems = [
  {
    title: "داشبورد",
    href: "/",
    icon: "⌂",
  },
  {
    title: "پزشکان",
    href: "/doctors",
    icon: "⚕",
  },
  {
    title: "بیماران",
    href: "/patients",
    icon: "♙",
  },
  {
    title: "نوبت‌ها",
    href: "/appointments",
    icon: "◷",
  },
  {
    title: "تقویم روزانه",
    href: "/calendar",
    icon: "▣",
  },
  {
    title: "گزارش‌ها",
    href: "/reports",
    icon: "▥",
  },
];

// ======================================
// آیتم‌های منوی پزشک
//
// فعلاً فقط پنل اختصاصی پزشک نمایش داده می‌شود.
// در مرحله بعد، نوبت‌های پزشک و برنامه کاری خودش
// به همین منو اضافه می‌شوند.
// ======================================
const doctorNavigationItems = [
  {
    title: "پنل پزشک",
    href: "/doctor-panel",
    icon: "⚕",
  },
];

// ======================================
// بررسی فعال بودن آیتم منو
// ======================================
function isMenuItemActive(pathname, href) {
  if (href === "/") {
    return pathname === "/";
  }

  return pathname === href || pathname.startsWith(`${href}/`);
}

// ======================================
// منوی کناری سامانه
// ======================================
export default function Sidebar({ user }) {
  // گرفتن مسیر فعلی صفحه
  const pathname = usePathname();

  // --------------------------------------
  // صفحه Login نباید Sidebar داشته باشد.
  // --------------------------------------
  if (
    !user ||
    pathname === "/login" ||
    pathname === "/after-login"
  ) {
    return null;
  }

  // بررسی نقش کاربر
  const isDoctor = user.role === "DOCTOR";

  // تعیین منوی مناسب براساس نقش
  const navigationItems = isDoctor
    ? doctorNavigationItems
    : adminNavigationItems;

  // تعیین مسیر لوگو
  const homePath = isDoctor
    ? "/doctor-panel"
    : "/";

  // عنوان مناسب برای نقش کاربر
  const roleTitle = isDoctor
    ? "پزشک"
    : "مدیر سامانه";

  return (
    <aside className="relative flex w-full flex-col overflow-hidden border-b border-slate-200 bg-white shadow-sm md:sticky md:top-0 md:h-screen md:w-[280px] md:flex-none md:border-b-0 md:border-l">
      {/* ======================================
          المان‌های تزئینی پس‌زمینه
      ====================================== */}
      <div className="pointer-events-none absolute -top-24 -left-24 h-56 w-56 rounded-full bg-blue-100 blur-3xl" />

      <div className="pointer-events-none absolute top-40 -right-28 h-56 w-56 rounded-full bg-cyan-100/70 blur-3xl" />

      {/* ======================================
          لوگو و عنوان
      ====================================== */}
      <div className="relative border-b border-slate-100 px-5 py-5">
        <Link
          href={homePath}
          className="group flex items-center gap-3"
        >
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-600 to-cyan-500 text-2xl text-white shadow-lg shadow-blue-200 transition group-hover:scale-105">
            ✚
          </div>

          <div className="min-w-0">
            <h1 className="truncate text-lg font-extrabold tracking-tight text-slate-900">
              مطب پزشک
            </h1>

            <p className="mt-1 text-xs font-medium text-slate-500">
              {isDoctor
                ? "پنل اختصاصی پزشک"
                : "سامانه مدیریت نوبت‌ها"}
            </p>
          </div>
        </Link>
      </div>

      {/* ======================================
          اطلاعات کاربر واردشده
      ====================================== */}
      <div className="relative px-4 pt-4">
        <div className="rounded-2xl border border-blue-100 bg-blue-50 p-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-lg text-white">
              {isDoctor ? "⚕" : "♛"}
            </div>

            <div className="min-w-0">
              <p className="truncate text-sm font-extrabold text-slate-800">
                {user.name || user.username}
              </p>

              <p className="mt-1 text-xs font-medium text-blue-700">
                {roleTitle}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* ======================================
          آیتم‌های منو
      ====================================== */}
      <nav className="relative flex gap-2 overflow-x-auto px-4 py-4 md:flex-col md:overflow-visible">
        <p className="hidden px-3 pb-2 pt-1 text-[11px] font-bold tracking-wider text-slate-400 md:block">
          منوی اصلی
        </p>

        {navigationItems.map((item) => {
          const active = isMenuItemActive(
            pathname,
            item.href
          );

          return (
            <Link
              key={item.href}
              href={item.href}
              className={`group flex shrink-0 items-center gap-3 rounded-2xl px-4 py-3 text-sm font-semibold transition-all duration-200 ${
                active
                  ? "bg-gradient-to-l from-blue-600 to-blue-500 text-white shadow-lg shadow-blue-200"
                  : "text-slate-600 hover:bg-blue-50 hover:text-blue-700"
              }`}
            >
              <span
                className={`flex h-8 w-8 items-center justify-center rounded-xl text-lg transition ${
                  active
                    ? "bg-white/20 text-white"
                    : "bg-slate-100 text-slate-500 group-hover:bg-blue-100 group-hover:text-blue-700"
                }`}
              >
                {item.icon}
              </span>

              <span>{item.title}</span>

              {active && (
                <span className="mr-auto h-2 w-2 rounded-full bg-white/80" />
              )}
            </Link>
          );
        })}
      </nav>

      {/* ======================================
          بخش پایین Sidebar
      ====================================== */}
      <div className="relative mt-auto hidden border-t border-slate-100 p-5 md:block">
        <div className="rounded-2xl bg-slate-50 p-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
              ✓
            </div>

            <div>
              <p className="text-xs font-bold text-slate-700">
                ورود موفق
              </p>

              <p className="mt-1 text-[11px] text-slate-500">
                حساب {roleTitle} فعال است
              </p>
            </div>
          </div>
        </div>

        {/* دکمه خروج */}
        <form action={logout} className="mt-3">
          <button
            type="submit"
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-red-50 px-4 py-3 text-sm font-bold text-red-700 transition hover:bg-red-100"
          >
            <span>←</span>
            خروج از حساب
          </button>
        </form>

        
      </div>
    </aside>
  );
}