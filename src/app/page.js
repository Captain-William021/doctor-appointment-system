import Link from "next/link";

import { prisma } from "../lib/prisma";
import { requireAdmin } from "../lib/authorization";

// ======================================
// اجبار به خواندن اطلاعات جدید از دیتابیس
//
// داشبورد باید بعد از ثبت، ویرایش یا حذف
// پزشک، بیمار و نوبت، اطلاعات تازه را نمایش دهد.
// ======================================
export const dynamic = "force-dynamic";

// ======================================
// تبدیل تاریخ به کلید قابل مقایسه بر اساس زمان تهران
//
// نمونه خروجی:
// 2026-06-23
//
// با این تابع می‌توانیم بفهمیم یک نوبت
// مربوط به امروز است یا خیر.
// ======================================
function getTehranDateKey(date) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Tehran",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(date));

  const getPart = (type) =>
    parts.find((part) => part.type === type)?.value;

  const year = getPart("year");
  const month = getPart("month");
  const day = getPart("day");

  return `${year}-${month}-${day}`;
}

// ======================================
// نمایش تاریخ و ساعت نوبت به فارسی
// ======================================
function formatAppointmentDate(date) {
  return new Intl.DateTimeFormat("fa-IR", {
    timeZone: "Asia/Tehran",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(date));
}

// ======================================
// نمایش فقط ساعت نوبت
// ======================================
function formatAppointmentTime(date) {
  return new Intl.DateTimeFormat("fa-IR", {
    timeZone: "Asia/Tehran",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date(date));
}

// ======================================
// تبدیل عدد به رقم فارسی
// ======================================
function formatNumber(number) {
  return new Intl.NumberFormat("fa-IR").format(number);
}

// ======================================
// تعیین رنگ مناسب برای وضعیت نوبت
// ======================================
function getStatusClass(status) {
  const statusClasses = {
    "ثبت شده":
      "border-blue-200 bg-blue-50 text-blue-700",

    "رزرو شده":
      "border-indigo-200 bg-indigo-50 text-indigo-700",

    "تأیید شده":
      "border-emerald-200 bg-emerald-50 text-emerald-700",

    "انجام شده":
      "border-slate-200 bg-slate-100 text-slate-700",

    "لغو شده":
      "border-red-200 bg-red-50 text-red-700",

    "عدم مراجعه":
      "border-orange-200 bg-orange-50 text-orange-700",
  };

  return (
    statusClasses[status] ||
    "border-slate-200 bg-slate-100 text-slate-700"
  );
}

// ======================================
// بررسی فعال بودن نوبت
//
// نوبت‌های انجام‌شده، لغوشده و عدم مراجعه
// در آمار نوبت‌های فعال حساب نمی‌شوند.
// ======================================
function isActiveAppointment(status) {
  const activeStatuses = [
    "ثبت شده",
    "رزرو شده",
    "تأیید شده",
  ];

  return activeStatuses.includes(status);
}

// ======================================
// داشبورد اصلی مدیر سامانه
// ======================================
export default async function HomePage() {
  // --------------------------------------
  // محافظت از صفحه
  //
  // فقط مدیر اجازه ورود به داشبورد اصلی را دارد.
  // اگر پزشک وارد این آدرس شود، به /doctor-panel می‌رود.
  // اگر کاربر وارد نشده باشد، به /login می‌رود.
  // --------------------------------------
  await requireAdmin();

  // --------------------------------------
  // دریافت اطلاعات اصلی داشبورد
  //
  // Promise.all باعث می‌شود درخواست‌ها هم‌زمان
  // اجرا شوند و سرعت صفحه بهتر باشد.
  // --------------------------------------
  const [doctorsCount, patientsCount, appointments] =
    await Promise.all([
      // تعداد پزشکان
      prisma.doctor.count(),

      // تعداد بیماران
      prisma.patient.count(),

      // دریافت نوبت‌ها همراه اطلاعات پزشک و بیمار
      prisma.appointment.findMany({
        include: {
          doctor: {
            select: {
              id: true,
              name: true,
              specialty: true,
            },
          },

          patient: {
            select: {
              id: true,
              name: true,
              phone: true,
            },
          },
        },

        // مرتب‌سازی از نزدیک‌ترین نوبت به دورترین نوبت
        orderBy: {
          appointmentDate: "asc",
        },
      }),
    ]);

  // --------------------------------------
  // زمان فعلی و تاریخ امروز در منطقه تهران
  // --------------------------------------
  const now = new Date();
  const todayKey = getTehranDateKey(now);

  // --------------------------------------
  // نوبت‌های فعال امروز
  // --------------------------------------
  const todayAppointments = appointments.filter(
    (appointment) =>
      getTehranDateKey(appointment.appointmentDate) ===
        todayKey &&
      isActiveAppointment(appointment.status)
  );

  // --------------------------------------
  // نوبت‌های فعال آینده
  // --------------------------------------
  const upcomingAppointments = appointments.filter(
    (appointment) =>
      new Date(appointment.appointmentDate) >= now &&
      isActiveAppointment(appointment.status)
  );

  // فقط پنج نوبت آینده در داشبورد نمایش داده می‌شود.
  const nextAppointments = upcomingAppointments.slice(0, 5);

  // تعداد نوبت‌های انجام‌شده
  const completedAppointments = appointments.filter(
    (appointment) => appointment.status === "انجام شده"
  );

  return (
    <main
      className="min-h-screen bg-slate-100 p-4 sm:p-6 lg:p-8"
      dir="rtl"
    >
      {/* ======================================
          هدر اصلی داشبورد
      ====================================== */}
      <header className="relative mb-7 overflow-hidden rounded-[28px] bg-gradient-to-l from-blue-700 via-indigo-600 to-cyan-500 p-6 text-white shadow-xl shadow-blue-200 sm:p-8 lg:p-10">
        {/* دایره‌های تزئینی پس‌زمینه */}
        <div className="pointer-events-none absolute -left-20 -top-24 h-72 w-72 rounded-full bg-white/10 blur-2xl" />

        <div className="pointer-events-none absolute -bottom-32 right-1/3 h-80 w-80 rounded-full bg-cyan-200/20 blur-3xl" />

        <div className="relative flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-medium text-blue-50 backdrop-blur-sm">
              <span className="h-2 w-2 rounded-full bg-cyan-200" />
              پنل مدیریت مطب
            </span>

            <h1 className="mt-5 text-3xl font-extrabold tracking-tight sm:text-4xl">
              سامانه نوبت‌دهی پزشکان
            </h1>

            <p className="mt-3 max-w-xl text-sm leading-7 text-blue-50 sm:text-base">
              مدیریت پزشکان، بیماران، برنامه کاری و نوبت‌های ثبت‌شده در یک داشبورد یکپارچه
            </p>
          </div>

          {/* دکمه‌های سریع هدر */}
          <div className="flex flex-wrap gap-3">
            <Link
              href="/appointments/new"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-bold text-blue-700 shadow-lg shadow-blue-950/20 transition hover:-translate-y-0.5 hover:bg-blue-50"
            >
              <span className="text-lg">+</span>
              ثبت نوبت جدید
            </Link>

            <Link
              href="/calendar"
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/25 bg-white/10 px-5 py-3 text-sm font-bold text-white backdrop-blur-sm transition hover:bg-white/20"
            >
              <span>▣</span>
              تقویم روزانه
            </Link>
          </div>
        </div>
      </header>

      {/* ======================================
          کارت‌های آماری
      ====================================== */}
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {/* تعداد بیماران */}
        <article className="relative overflow-hidden rounded-2xl border border-blue-100 bg-white p-5 shadow-sm">
          <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-l from-blue-600 to-cyan-400" />

          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-slate-500">
                تعداد بیماران
              </p>

              <p className="mt-3 text-4xl font-extrabold text-blue-600">
                {formatNumber(patientsCount)}
              </p>
            </div>

            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-100 text-2xl">
              🧑
            </div>
          </div>

          <Link
            href="/patients"
            className="mt-5 inline-flex text-sm font-bold text-blue-600 transition hover:text-blue-800"
          >
            مدیریت بیماران ←
          </Link>
        </article>

        {/* تعداد پزشکان */}
        <article className="relative overflow-hidden rounded-2xl border border-emerald-100 bg-white p-5 shadow-sm">
          <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-l from-emerald-600 to-teal-400" />

          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-slate-500">
                تعداد پزشکان
              </p>

              <p className="mt-3 text-4xl font-extrabold text-emerald-600">
                {formatNumber(doctorsCount)}
              </p>
            </div>

            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-100 text-2xl">
              ⚕
            </div>
          </div>

          <Link
            href="/doctors"
            className="mt-5 inline-flex text-sm font-bold text-emerald-600 transition hover:text-emerald-800"
          >
            مدیریت پزشکان ←
          </Link>
        </article>

        {/* نوبت‌های فعال امروز */}
        <article className="relative overflow-hidden rounded-2xl border border-orange-100 bg-white p-5 shadow-sm">
          <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-l from-orange-600 to-amber-400" />

          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-slate-500">
                نوبت‌های فعال امروز
              </p>

              <p className="mt-3 text-4xl font-extrabold text-orange-600">
                {formatNumber(todayAppointments.length)}
              </p>
            </div>

            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-orange-100 text-2xl">
              ◷
            </div>
          </div>

          <Link
            href="/appointments"
            className="mt-5 inline-flex text-sm font-bold text-orange-600 transition hover:text-orange-800"
          >
            مشاهده نوبت‌ها ←
          </Link>
        </article>

        {/* نوبت‌های انجام‌شده */}
        <article className="relative overflow-hidden rounded-2xl border border-violet-100 bg-white p-5 shadow-sm">
          <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-l from-violet-600 to-fuchsia-400" />

          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-slate-500">
                نوبت‌های انجام‌شده
              </p>

              <p className="mt-3 text-4xl font-extrabold text-violet-600">
                {formatNumber(completedAppointments.length)}
              </p>
            </div>

            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-violet-100 text-2xl">
              ✓
            </div>
          </div>

          <Link
            href="/reports"
            className="mt-5 inline-flex text-sm font-bold text-violet-600 transition hover:text-violet-800"
          >
            مشاهده گزارش‌ها ←
          </Link>
        </article>
      </section>

      {/* ======================================
          دسترسی سریع
      ====================================== */}
      <section className="mt-8">
        <div className="mb-5">
          <p className="text-sm font-bold text-blue-600">
            دسترسی سریع
          </p>

          <h2 className="mt-1 text-2xl font-extrabold text-slate-900">
            بخش‌های اصلی سامانه
          </h2>

          <p className="mt-2 text-sm text-slate-500">
            از این قسمت سریع‌تر وارد بخش موردنظر خودت شو.
          </p>
        </div>

        <div className="grid gap-5 md:grid-cols-3">
          {/* کارت پزشکان */}
          <Link
            href="/doctors"
            className="group relative overflow-hidden rounded-[24px] border border-blue-100 bg-white p-6 shadow-sm transition hover:-translate-y-1 hover:shadow-lg hover:shadow-blue-100"
          >
            <div className="absolute -left-10 -top-10 h-28 w-28 rounded-full bg-blue-50 transition group-hover:scale-125" />

            <div className="relative">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-100 text-3xl">
                👨‍⚕️
              </div>

              <h3 className="mt-5 text-xl font-extrabold text-slate-900">
                پزشکان
              </h3>

              <p className="mt-2 text-sm leading-7 text-slate-500">
                ثبت پزشک جدید، ویرایش اطلاعات، مشاهده پرونده و تعریف برنامه کاری
              </p>

              <p className="mt-5 text-sm font-bold text-blue-600">
                ورود به بخش پزشکان ←
              </p>
            </div>
          </Link>

          {/* کارت بیماران */}
          <Link
            href="/patients"
            className="group relative overflow-hidden rounded-[24px] border border-emerald-100 bg-white p-6 shadow-sm transition hover:-translate-y-1 hover:shadow-lg hover:shadow-emerald-100"
          >
            <div className="absolute -left-10 -top-10 h-28 w-28 rounded-full bg-emerald-50 transition group-hover:scale-125" />

            <div className="relative">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-100 text-3xl">
                🧑‍🤝‍🧑
              </div>

              <h3 className="mt-5 text-xl font-extrabold text-slate-900">
                بیماران
              </h3>

              <p className="mt-2 text-sm leading-7 text-slate-500">
                ثبت پرونده بیمار، ویرایش اطلاعات و مشاهده سوابق نوبت‌های بیمار
              </p>

              <p className="mt-5 text-sm font-bold text-emerald-600">
                ورود به بخش بیماران ←
              </p>
            </div>
          </Link>

          {/* کارت نوبت‌ها */}
          <Link
            href="/appointments"
            className="group relative overflow-hidden rounded-[24px] border border-violet-100 bg-white p-6 shadow-sm transition hover:-translate-y-1 hover:shadow-lg hover:shadow-violet-100"
          >
            <div className="absolute -left-10 -top-10 h-28 w-28 rounded-full bg-violet-50 transition group-hover:scale-125" />

            <div className="relative">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-violet-100 text-3xl">
                📅
              </div>

              <h3 className="mt-5 text-xl font-extrabold text-slate-900">
                نوبت‌ها
              </h3>

              <p className="mt-2 text-sm leading-7 text-slate-500">
                ثبت نوبت جدید، ویرایش، تغییر وضعیت، حذف و مشاهده همه نوبت‌ها
              </p>

              <p className="mt-5 text-sm font-bold text-violet-600">
                ورود به بخش نوبت‌ها ←
              </p>
            </div>
          </Link>
        </div>
      </section>

      {/* ======================================
          نزدیک‌ترین نوبت‌های آینده
      ====================================== */}
      <section className="mt-8 overflow-hidden rounded-[26px] border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col gap-4 border-b border-slate-100 bg-gradient-to-l from-slate-50 to-white p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-bold text-indigo-600">
              برنامه نوبت‌ها
            </p>

            <h2 className="mt-1 text-2xl font-extrabold text-slate-900">
              نزدیک‌ترین نوبت‌های فعال
            </h2>

            <p className="mt-2 text-sm text-slate-500">
              پنج نوبت فعال بعدی که در سامانه ثبت شده‌اند.
            </p>
          </div>

          <Link
            href="/appointments"
            className="inline-flex w-fit items-center justify-center rounded-xl border border-indigo-200 bg-white px-4 py-2.5 text-sm font-bold text-indigo-700 transition hover:bg-indigo-50"
          >
            مشاهده همه نوبت‌ها
          </Link>
        </div>

        {/* اگر نوبت آینده‌ای وجود نداشته باشد */}
        {nextAppointments.length === 0 ? (
          <div className="p-10 text-center">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-indigo-50 text-3xl">
              🗓️
            </div>

            <h3 className="mt-5 text-xl font-extrabold text-slate-900">
              نوبت فعال آینده‌ای وجود ندارد
            </h3>

            <p className="mx-auto mt-2 max-w-md text-sm leading-7 text-slate-500">
              هنوز نوبت فعالی برای روزهای آینده ثبت نشده است. از دکمه زیر می‌توانی اولین نوبت را ثبت کنی.
            </p>

            <Link
              href="/appointments/new"
              className="mt-6 inline-flex rounded-xl bg-indigo-600 px-5 py-3 text-sm font-bold text-white shadow-lg shadow-indigo-200 transition hover:bg-indigo-700"
            >
              + ثبت نوبت جدید
            </Link>
          </div>
        ) : (
          <>
            {/* نمایش موبایل */}
            <div className="grid gap-4 p-4 md:hidden">
              {nextAppointments.map((appointment) => (
                <article
                  key={appointment.id}
                  className="rounded-2xl border border-slate-200 bg-slate-50 p-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs text-slate-500">
                        بیمار
                      </p>

                      <p className="mt-1 truncate text-lg font-extrabold text-slate-900">
                        {appointment.patient.name}
                      </p>

                      <p
                        className="mt-1 text-xs text-slate-500"
                        dir="ltr"
                      >
                        {appointment.patient.phone}
                      </p>
                    </div>

                    <span
                      className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-bold ${getStatusClass(
                        appointment.status
                      )}`}
                    >
                      {appointment.status}
                    </span>
                  </div>

                  <div className="mt-4 grid gap-3 border-t border-slate-200 pt-4">
                    <div>
                      <p className="text-xs text-slate-500">
                        پزشک
                      </p>

                      <p className="mt-1 text-sm font-bold text-slate-800">
                        {appointment.doctor.name}
                      </p>

                      <p className="mt-1 text-xs text-indigo-700">
                        {appointment.doctor.specialty}
                      </p>
                    </div>

                    <div>
                      <p className="text-xs text-slate-500">
                        زمان نوبت
                      </p>

                      <p className="mt-1 text-sm font-bold text-slate-800">
                        {formatAppointmentDate(
                          appointment.appointmentDate
                        )}
                      </p>
                    </div>
                  </div>
                </article>
              ))}
            </div>

            {/* نمایش دسکتاپ */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[780px] text-right">
                <thead className="bg-slate-50 text-sm text-slate-600">
                  <tr>
                    <th className="p-4 font-bold">بیمار</th>
                    <th className="p-4 font-bold">پزشک</th>
                    <th className="p-4 font-bold">تخصص</th>
                    <th className="p-4 font-bold">زمان نوبت</th>
                    <th className="p-4 font-bold">وضعیت</th>
                  </tr>
                </thead>

                <tbody>
                  {nextAppointments.map((appointment) => (
                    <tr
                      key={appointment.id}
                      className="border-t border-slate-100 transition hover:bg-slate-50"
                    >
                      {/* اطلاعات بیمار */}
                      <td className="p-4">
                        <p className="font-bold text-slate-800">
                          {appointment.patient.name}
                        </p>

                        <p
                          className="mt-1 text-xs text-slate-500"
                          dir="ltr"
                        >
                          {appointment.patient.phone}
                        </p>
                      </td>

                      {/* اطلاعات پزشک */}
                      <td className="p-4 font-bold text-slate-800">
                        {appointment.doctor.name}
                      </td>

                      {/* تخصص پزشک */}
                      <td className="p-4 text-slate-600">
                        {appointment.doctor.specialty}
                      </td>

                      {/* تاریخ و ساعت */}
                      <td className="p-4 text-sm text-slate-700">
                        <p>
                          {formatAppointmentDate(
                            appointment.appointmentDate
                          )}
                        </p>

                        <p className="mt-1 text-xs text-slate-500">
                          ساعت{" "}
                          {formatAppointmentTime(
                            appointment.appointmentDate
                          )}
                        </p>
                      </td>

                      {/* وضعیت */}
                      <td className="p-4">
                        <span
                          className={`inline-flex rounded-full border px-3 py-1.5 text-xs font-bold ${getStatusClass(
                            appointment.status
                          )}`}
                        >
                          {appointment.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </main>
  );
}