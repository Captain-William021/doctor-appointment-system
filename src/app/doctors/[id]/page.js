import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "../../../lib/prisma";
import { weekDays } from "../../../lib/appointment-utils";

// ======================================
// وضعیت‌هایی که همچنان نوبت فعال محسوب می‌شوند
// ======================================
const activeStatuses = [
  "ثبت شده",
  "رزرو شده",
  "تأیید شده",
];

// ======================================
// نمایش عدد به فارسی
// ======================================
function formatNumber(number) {
  return new Intl.NumberFormat("fa-IR").format(number);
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
// نمایش یک تاریخ ساده به فارسی
// ======================================
function formatSimpleDate(date) {
  return new Intl.DateTimeFormat("fa-IR", {
    timeZone: "Asia/Tehran",
    dateStyle: "medium",
  }).format(new Date(date));
}

// ======================================
// رنگ نمایشی وضعیت نوبت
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
// صفحه پرونده پزشک
// ======================================
export default async function DoctorProfilePage({ params }) {
  // در نسخه‌های جدید Next.js، params ممکن است Promise باشد.
  const { id } = await params;

  // تبدیل شناسه موجود در آدرس به عدد
  const doctorId = Number(id);

  // بررسی معتبر بودن شناسه
  if (!Number.isInteger(doctorId) || doctorId <= 0) {
    notFound();
  }

  // ======================================
  // دریافت پزشک، برنامه کاری و تمام نوبت‌ها
  // ======================================
  const doctor = await prisma.doctor.findUnique({
    where: {
      id: doctorId,
    },

    include: {
      // برنامه کاری هفتگی پزشک
      availabilities: {
        orderBy: {
          dayOfWeek: "asc",
        },
      },

      // نوبت‌های پزشک همراه اطلاعات بیمار
      appointments: {
        include: {
          patient: {
            select: {
              id: true,
              name: true,
              phone: true,
              nationalCode: true,
            },
          },
        },

        // جدیدترین نوبت‌ها در ابتدای لیست
        orderBy: {
          appointmentDate: "desc",
        },
      },
    },
  });

  // اگر پزشک وجود نداشت
  if (!doctor) {
    notFound();
  }

  // ======================================
  // ساخت Map از برنامه کاری پزشک
  //
  // مثال:
  // availabilityMap.get(0)
  // برنامه کاری شنبه را برمی‌گرداند.
  // ======================================
  const availabilityMap = new Map(
    doctor.availabilities.map((availability) => [
      availability.dayOfWeek,
      availability,
    ])
  );

  // ======================================
  // محاسبه آمار نوبت‌های پزشک
  // ======================================
  const totalAppointments = doctor.appointments.length;

  const activeAppointments = doctor.appointments.filter(
    (appointment) =>
      activeStatuses.includes(appointment.status)
  );

  const completedAppointments = doctor.appointments.filter(
    (appointment) =>
      appointment.status === "انجام شده"
  );

  const canceledAppointments = doctor.appointments.filter(
    (appointment) =>
      appointment.status === "لغو شده"
  );

  const noShowAppointments = doctor.appointments.filter(
    (appointment) =>
      appointment.status === "عدم مراجعه"
  );

  // تعداد روزهای فعال کاری پزشک
  const activeWorkDays = doctor.availabilities.filter(
    (availability) => availability.isActive
  );

  // تاریخ و ساعت فعلی برای جداکردن نوبت‌های آینده
  const now = new Date();

  // نوبت‌های آینده پزشک
  const upcomingAppointments = doctor.appointments.filter(
    (appointment) =>
      activeStatuses.includes(appointment.status) &&
      new Date(appointment.appointmentDate) >= now
  );

  // آخرین نوبت‌ها برای نمایش سریع در موبایل و دسکتاپ
  const recentAppointments = doctor.appointments.slice(0, 12);

  return (
    <main
      className="min-h-screen bg-slate-100 p-4 sm:p-6 lg:p-8"
      dir="rtl"
    >
      {/* ======================================
          هدر اصلی پرونده پزشک
      ====================================== */}
      <header className="relative mb-7 overflow-hidden rounded-[28px] bg-gradient-to-l from-blue-800 via-indigo-700 to-violet-600 p-6 text-white shadow-xl shadow-indigo-200 sm:p-8 lg:p-10">
        {/* المان‌های تزئینی پس‌زمینه */}
        <div className="pointer-events-none absolute -top-24 -left-20 h-72 w-72 rounded-full bg-white/10 blur-2xl" />

        <div className="pointer-events-none absolute -bottom-32 right-1/3 h-80 w-80 rounded-full bg-cyan-200/20 blur-3xl" />

        <div className="pointer-events-none absolute left-14 top-10 hidden h-20 w-20 rotate-12 rounded-3xl border border-white/20 bg-white/10 lg:block" />

        <div className="relative flex flex-col gap-7 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <div className="flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-medium text-indigo-50 backdrop-blur-sm">
                <span className="h-2 w-2 rounded-full bg-emerald-300" />
                پرونده پزشک
              </span>

              <span className="rounded-full bg-white/15 px-3 py-1.5 text-xs font-medium text-indigo-50">
                {formatNumber(totalAppointments)} نوبت ثبت‌شده
              </span>
            </div>

            <div className="mt-5 flex items-center gap-4">
              <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-3xl border border-white/20 bg-white/10 text-3xl shadow-lg shadow-indigo-950/20">
                👨‍⚕️
              </div>

              <div>
                <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
                  {doctor.name}
                </h1>

                <p className="mt-2 text-sm font-medium text-cyan-100 sm:text-base">
                  {doctor.specialty}
                </p>
              </div>
            </div>

            <p className="mt-5 max-w-xl text-sm leading-7 text-indigo-50 sm:text-base">
              اطلاعات تماس، برنامه کاری هفتگی، آمار نوبت‌ها و تاریخچه
              مراجعات این پزشک را از همین صفحه مدیریت کن.
            </p>
          </div>

          {/* دکمه‌های صفحه */}
          <div className="flex flex-wrap gap-3">
            <Link
              href="/appointments/new"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-bold text-indigo-700 shadow-lg shadow-indigo-950/20 transition hover:-translate-y-0.5 hover:bg-indigo-50"
            >
              <span className="text-lg leading-none">+</span>
              ثبت نوبت
            </Link>

            <Link
              href={`/doctors/${doctor.id}/schedule`}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/25 bg-white/10 px-5 py-3 text-sm font-bold text-white backdrop-blur-sm transition hover:-translate-y-0.5 hover:bg-white/20"
            >
              <span>◷</span>
              برنامه کاری
            </Link>

            <Link
              href={`/doctors/${doctor.id}/edit`}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/25 bg-white/10 px-5 py-3 text-sm font-bold text-white backdrop-blur-sm transition hover:-translate-y-0.5 hover:bg-white/20"
            >
              <span>✎</span>
              ویرایش
            </Link>
          </div>
        </div>
      </header>

      {/* ======================================
          اطلاعات اصلی و آمار پزشک
      ====================================== */}
      <section className="mb-9 grid gap-5 xl:grid-cols-[1.15fr_0.85fr]">
        {/* کارت اطلاعات پزشک */}
        <article className="overflow-hidden rounded-[26px] border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-100 bg-gradient-to-l from-slate-50 to-white p-5 sm:p-6">
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-blue-100 text-xl">
                👤
              </div>

              <div>
                <p className="text-sm font-bold text-blue-600">
                  اطلاعات پزشک
                </p>

                <h2 className="mt-1 text-xl font-extrabold text-slate-900">
                  مشخصات و اطلاعات تماس
                </h2>

                <p className="mt-1 text-sm text-slate-500">
                  اطلاعات اصلی ثبت‌شده برای این پزشک در سامانه.
                </p>
              </div>
            </div>
          </div>

          <div className="p-5 sm:p-6">
            <div className="grid gap-4 sm:grid-cols-2">
              {/* شماره تماس */}
              <div className="rounded-2xl border border-slate-100 bg-slate-50 p-4">
                <div className="flex items-center gap-2">
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-100 text-sm">
                    ☎
                  </span>

                  <p className="text-xs font-medium text-slate-500">
                    شماره تماس
                  </p>
                </div>

                <p
                  className="mt-3 text-sm font-extrabold text-slate-800"
                  dir="ltr"
                >
                  {doctor.phone}
                </p>
              </div>

              {/* روزهای کاری فعال */}
              <div className="rounded-2xl border border-slate-100 bg-slate-50 p-4">
                <div className="flex items-center gap-2">
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-100 text-sm">
                    ◷
                  </span>

                  <p className="text-xs font-medium text-slate-500">
                    روزهای کاری فعال
                  </p>
                </div>

                <p className="mt-3 text-sm font-extrabold text-slate-800">
                  {formatNumber(activeWorkDays.length)} روز در هفته
                </p>
              </div>

              {/* تاریخ ثبت */}
              <div className="rounded-2xl border border-slate-100 bg-slate-50 p-4">
                <div className="flex items-center gap-2">
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-violet-100 text-sm">
                    +
                  </span>

                  <p className="text-xs font-medium text-slate-500">
                    تاریخ ثبت پزشک
                  </p>
                </div>

                <p className="mt-3 text-sm font-extrabold text-slate-800">
                  {formatSimpleDate(doctor.createdAt)}
                </p>
              </div>

              {/* آخرین ویرایش */}
              <div className="rounded-2xl border border-slate-100 bg-slate-50 p-4">
                <div className="flex items-center gap-2">
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-100 text-sm">
                    ✎
                  </span>

                  <p className="text-xs font-medium text-slate-500">
                    آخرین ویرایش اطلاعات
                  </p>
                </div>

                <p className="mt-3 text-sm font-extrabold text-slate-800">
                  {formatSimpleDate(doctor.updatedAt)}
                </p>
              </div>
            </div>

            <div className="mt-5 flex flex-wrap gap-3 border-t border-slate-100 pt-5">
              <Link
                href={`/doctors/${doctor.id}/schedule`}
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-bold text-white shadow-lg shadow-indigo-200 transition hover:-translate-y-0.5 hover:bg-indigo-700"
              >
                <span>◷</span>
                تنظیم برنامه کاری
              </Link>

              <Link
                href={`/doctors/${doctor.id}/edit`}
                className="inline-flex items-center gap-2 rounded-xl bg-slate-100 px-4 py-2.5 text-sm font-bold text-slate-700 transition hover:bg-slate-200"
              >
                <span>✎</span>
                ویرایش مشخصات
              </Link>
            </div>
          </div>
        </article>

        {/* کارت خلاصه آماری */}
        <article className="relative overflow-hidden rounded-[26px] bg-gradient-to-br from-blue-700 via-indigo-700 to-violet-700 p-6 text-white shadow-xl shadow-indigo-200">
          <div className="pointer-events-none absolute -left-16 -top-16 h-48 w-48 rounded-full bg-white/10 blur-2xl" />

          <div className="pointer-events-none absolute -bottom-20 right-1/3 h-48 w-48 rounded-full bg-cyan-300/20 blur-3xl" />

          <div className="relative">
            <p className="text-sm font-bold text-indigo-100">
              خلاصه نوبت‌های پزشک
            </p>

            <div className="mt-3 flex items-end gap-3">
              <p className="text-5xl font-extrabold">
                {formatNumber(totalAppointments)}
              </p>

              <p className="pb-1 text-sm text-indigo-100">
                نوبت ثبت‌شده
              </p>
            </div>

            <div className="mt-7 grid grid-cols-2 gap-3">
              <div className="rounded-2xl border border-white/10 bg-white/10 p-4 backdrop-blur-sm">
                <p className="text-xs text-indigo-100">
                  نوبت فعال
                </p>

                <p className="mt-2 text-2xl font-extrabold">
                  {formatNumber(activeAppointments.length)}
                </p>
              </div>

              <div className="rounded-2xl border border-white/10 bg-white/10 p-4 backdrop-blur-sm">
                <p className="text-xs text-indigo-100">
                  نوبت آینده
                </p>

                <p className="mt-2 text-2xl font-extrabold">
                  {formatNumber(upcomingAppointments.length)}
                </p>
              </div>

              <div className="rounded-2xl border border-white/10 bg-white/10 p-4 backdrop-blur-sm">
                <p className="text-xs text-indigo-100">
                  انجام‌شده
                </p>

                <p className="mt-2 text-2xl font-extrabold">
                  {formatNumber(completedAppointments.length)}
                </p>
              </div>

              <div className="rounded-2xl border border-white/10 bg-white/10 p-4 backdrop-blur-sm">
                <p className="text-xs text-indigo-100">
                  لغو / عدم مراجعه
                </p>

                <p className="mt-2 text-2xl font-extrabold">
                  {formatNumber(
                    canceledAppointments.length +
                      noShowAppointments.length
                  )}
                </p>
              </div>
            </div>

            <div className="mt-6 rounded-2xl border border-white/10 bg-white/10 p-4 text-sm leading-7 text-indigo-50 backdrop-blur-sm">
              این پزشک در {formatNumber(activeWorkDays.length)} روز
              هفته برنامه کاری فعال دارد.
            </div>
          </div>
        </article>
      </section>

      {/* ======================================
          برنامه کاری هفتگی پزشک
      ====================================== */}
      <section className="mb-10">
        <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-sm font-bold text-indigo-600">
              برنامه حضور پزشک
            </p>

            <h2 className="mt-1 text-2xl font-extrabold text-slate-900">
              برنامه کاری هفتگی
            </h2>

            <p className="mt-2 text-sm text-slate-500">
              ساعت‌های ویزیت و فاصله زمانی نوبت‌های پزشک در هر روز.
            </p>
          </div>

          <Link
            href={`/doctors/${doctor.id}/schedule`}
            className="inline-flex w-fit items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-bold text-white shadow-lg shadow-indigo-200 transition hover:-translate-y-0.5 hover:bg-indigo-700"
          >
            <span>✎</span>
            ویرایش برنامه کاری
          </Link>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
          {weekDays.map((day) => {
            // دریافت برنامه این روز
            const availability = availabilityMap.get(day.id);

            // فعال بودن روز
            const isActive =
              availability && availability.isActive;

            return (
              <article
                key={day.id}
                className={`relative overflow-hidden rounded-2xl border p-4 shadow-sm transition ${
                  isActive
                    ? "border-blue-100 bg-white hover:-translate-y-0.5 hover:shadow-md"
                    : "border-slate-200 bg-slate-100"
                }`}
              >
                {isActive && (
                  <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-l from-blue-600 to-cyan-400" />
                )}

                <div className="flex items-center justify-between gap-3">
                  <h3
                    className={`font-extrabold ${
                      isActive
                        ? "text-slate-900"
                        : "text-slate-500"
                    }`}
                  >
                    {day.title}
                  </h3>

                  <span
                    className={`rounded-full px-2.5 py-1 text-xs font-bold ${
                      isActive
                        ? "bg-emerald-100 text-emerald-700"
                        : "bg-slate-200 text-slate-500"
                    }`}
                  >
                    {isActive ? "فعال" : "تعطیل"}
                  </span>
                </div>

                {isActive ? (
                  <div className="mt-5">
                    <p
                      className="text-sm font-extrabold text-blue-700"
                      dir="ltr"
                    >
                      {availability.startTime} - {availability.endTime}
                    </p>

                    <p className="mt-2 text-xs leading-6 text-slate-500">
                      هر نوبت {formatNumber(availability.slotMinutes)} دقیقه
                    </p>
                  </div>
                ) : (
                  <div className="mt-5">
                    <p className="text-sm text-slate-400">
                      برنامه کاری ندارد
                    </p>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      </section>

      {/* ======================================
          عنوان تاریخچه نوبت‌ها
      ====================================== */}
      <section className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-bold text-indigo-600">
            سوابق مراجعه
          </p>

          <h2 className="mt-1 text-2xl font-extrabold text-slate-900">
            تاریخچه نوبت‌ها
          </h2>

          <p className="mt-2 text-sm text-slate-500">
            {formatNumber(totalAppointments)} نوبت برای این پزشک به ترتیب جدیدترین تاریخ نمایش داده می‌شود.
          </p>
        </div>

        {doctor.appointments.length > 0 && (
          <Link
            href={`/appointments?doctorId=${doctor.id}`}
            className="inline-flex w-fit items-center gap-2 text-sm font-bold text-indigo-600 transition hover:text-indigo-800"
          >
            مشاهده همه نوبت‌ها
            <span>←</span>
          </Link>
        )}
      </section>

      {/* ======================================
          حالت خالی نوبت‌ها
      ====================================== */}
      {doctor.appointments.length === 0 ? (
        <section className="rounded-[26px] border border-dashed border-slate-300 bg-white p-10 text-center shadow-sm sm:p-14">
          <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-3xl bg-indigo-50 text-4xl">
            📅
          </div>

          <h3 className="mt-6 text-2xl font-extrabold text-slate-900">
            هنوز نوبتی برای این پزشک ثبت نشده است
          </h3>

          <p className="mx-auto mt-3 max-w-lg text-sm leading-7 text-slate-500">
            ابتدا برنامه کاری پزشک را بررسی کن و سپس برای یکی از بیماران، نوبت جدید ثبت کن.
          </p>

          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <Link
              href={`/doctors/${doctor.id}/schedule`}
              className="inline-flex items-center gap-2 rounded-xl bg-slate-100 px-5 py-3 text-sm font-bold text-slate-700 transition hover:bg-slate-200"
            >
              <span>◷</span>
              برنامه کاری
            </Link>

            <Link
              href="/appointments/new"
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-bold text-white shadow-lg shadow-indigo-200 transition hover:-translate-y-0.5 hover:bg-indigo-700"
            >
              <span className="text-lg">+</span>
              ثبت اولین نوبت
            </Link>
          </div>
        </section>
      ) : (
        <>
          {/* ======================================
              کارت نوبت‌ها در موبایل
          ====================================== */}
          <section className="grid gap-4 md:hidden">
            {recentAppointments.map((appointment) => (
              <article
                key={appointment.id}
                className="relative overflow-hidden rounded-[24px] border border-slate-200 bg-white p-5 shadow-sm"
              >
                <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-l from-indigo-600 via-blue-500 to-cyan-400" />

                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-xs text-slate-500">
                      بیمار
                    </p>

                    <Link
                      href={`/patients/${appointment.patient.id}`}
                      className="mt-1 block text-lg font-extrabold text-slate-900 transition hover:text-indigo-700"
                    >
                      {appointment.patient.name}
                    </Link>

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

                <div className="mt-5 rounded-2xl bg-slate-50 p-4">
                  <div className="flex items-start gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-100 text-sm">
                      ⏱️
                    </div>

                    <div>
                      <p className="text-xs text-slate-500">
                        تاریخ و ساعت نوبت
                      </p>

                      <p className="mt-1 text-sm font-bold text-slate-800">
                        {formatAppointmentDate(
                          appointment.appointmentDate
                        )}
                      </p>
                    </div>
                  </div>

                  {appointment.notes && (
                    <div className="mt-4 border-t border-slate-200 pt-4">
                      <p className="text-xs text-slate-500">
                        توضیحات
                      </p>

                      <p className="mt-2 text-sm leading-7 text-slate-700">
                        {appointment.notes}
                      </p>
                    </div>
                  )}
                </div>

                <div className="mt-4 flex flex-wrap gap-2">
                  <Link
                    href={`/patients/${appointment.patient.id}`}
                    className="inline-flex items-center gap-2 rounded-lg bg-indigo-50 px-4 py-2 text-sm font-bold text-indigo-700 transition hover:bg-indigo-100"
                  >
                    <span>📁</span>
                    پرونده بیمار
                  </Link>

                  <Link
                    href={`/appointments/${appointment.id}/edit`}
                    className="inline-flex items-center gap-2 rounded-lg bg-amber-50 px-4 py-2 text-sm font-bold text-amber-700 transition hover:bg-amber-100"
                  >
                    <span>✎</span>
                    ویرایش نوبت
                  </Link>
                </div>
              </article>
            ))}
          </section>

          {/* ======================================
              جدول نوبت‌ها در دسکتاپ
          ====================================== */}
          <section className="hidden overflow-hidden rounded-[24px] border border-slate-200 bg-white shadow-sm md:block">
            <div className="flex items-center justify-between border-b border-slate-100 bg-gradient-to-l from-slate-50 to-white px-6 py-4">
              <p className="text-sm font-bold text-slate-700">
                نوبت‌های ثبت‌شده پزشک
              </p>

              <span className="rounded-full bg-indigo-50 px-3 py-1.5 text-xs font-bold text-indigo-700">
                {formatNumber(totalAppointments)} مورد
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="min-w-[1050px] w-full text-right">
                <thead className="bg-slate-50 text-sm text-slate-500">
                  <tr>
                    <th className="px-6 py-4 font-bold">
                      بیمار
                    </th>

                    <th className="px-6 py-4 font-bold">
                      شماره تماس
                    </th>

                    <th className="px-6 py-4 font-bold">
                      تاریخ و ساعت
                    </th>

                    <th className="px-6 py-4 font-bold">
                      توضیحات
                    </th>

                    <th className="px-6 py-4 font-bold">
                      وضعیت
                    </th>

                    <th className="px-6 py-4 font-bold">
                      عملیات
                    </th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-100">
                  {recentAppointments.map((appointment) => (
                    <tr
                      key={appointment.id}
                      className="transition hover:bg-indigo-50/40"
                    >
                      {/* بیمار */}
                      <td className="px-6 py-5">
                        <div className="flex items-center gap-3">
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-lg">
                            🧑
                          </div>

                          <Link
                            href={`/patients/${appointment.patient.id}`}
                            className="font-bold text-slate-900 transition hover:text-indigo-700"
                          >
                            {appointment.patient.name}
                          </Link>
                        </div>
                      </td>

                      {/* شماره تماس */}
                      <td
                        className="px-6 py-5 text-sm text-slate-600"
                        dir="ltr"
                      >
                        {appointment.patient.phone}
                      </td>

                      {/* تاریخ و ساعت */}
                      <td className="whitespace-nowrap px-6 py-5 text-sm font-medium text-slate-700">
                        {formatAppointmentDate(
                          appointment.appointmentDate
                        )}
                      </td>

                      {/* توضیحات */}
                      <td className="max-w-[260px] px-6 py-5">
                        {appointment.notes ? (
                          <p className="text-sm leading-7 text-slate-600">
                            {appointment.notes}
                          </p>
                        ) : (
                          <span className="text-sm text-slate-400">
                            بدون توضیحات
                          </span>
                        )}
                      </td>

                      {/* وضعیت */}
                      <td className="px-6 py-5">
                        <span
                          className={`inline-flex rounded-full border px-3 py-1.5 text-xs font-bold ${getStatusClass(
                            appointment.status
                          )}`}
                        >
                          {appointment.status}
                        </span>
                      </td>

                      {/* عملیات */}
                      <td className="px-6 py-5">
                        <div className="flex flex-wrap gap-2">
                          <Link
                            href={`/patients/${appointment.patient.id}`}
                            className="inline-flex items-center gap-2 rounded-lg bg-indigo-50 px-3 py-2 text-sm font-bold text-indigo-700 transition hover:bg-indigo-100"
                          >
                            <span>📁</span>
                            پرونده بیمار
                          </Link>

                          <Link
                            href={`/appointments/${appointment.id}/edit`}
                            className="inline-flex items-center gap-2 rounded-lg bg-amber-50 px-3 py-2 text-sm font-bold text-amber-700 transition hover:bg-amber-100"
                          >
                            <span>✎</span>
                            ویرایش
                          </Link>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {doctor.appointments.length > recentAppointments.length && (
              <div className="border-t border-slate-100 bg-slate-50 px-6 py-4">
                <Link
                  href={`/appointments?doctorId=${doctor.id}`}
                  className="inline-flex items-center gap-2 text-sm font-bold text-indigo-600 transition hover:text-indigo-800"
                >
                  مشاهده همه {formatNumber(totalAppointments)} نوبت پزشک
                  <span>←</span>
                </Link>
              </div>
            )}
          </section>
        </>
      )}

      {/* ======================================
          بازگشت به لیست پزشکان
      ====================================== */}
      <div className="mt-8">
        <Link
          href="/doctors"
          className="inline-flex items-center gap-2 text-sm font-bold text-slate-600 transition hover:text-indigo-700"
        >
          <span>→</span>
          بازگشت به فهرست پزشکان
        </Link>
      </div>
    </main>
  );
}