import Link from "next/link";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { auth } from "../../../auth";
import { prisma } from "../../lib/prisma";
import {
  getDateInTehran,
  getNextDateInput,
  zonedDateTimeToUtc,
} from "../../lib/appointment-utils";

// ======================================
// وضعیت‌هایی که نوبت فعال حساب می‌شوند
// ======================================
const activeStatuses = [
  "ثبت شده",
  "رزرو شده",
  "تأیید شده",
];

// ======================================
// وضعیت‌های قابل انتخاب توسط پزشک
// ======================================
const appointmentStatuses = [
  "ثبت شده",
  "رزرو شده",
  "تأیید شده",
  "انجام شده",
  "لغو شده",
  "عدم مراجعه",
];

// ======================================
// روزهای هفته برای نمایش برنامه کاری پزشک
// ======================================
const weekDays = [
  { id: 0, title: "شنبه" },
  { id: 1, title: "یکشنبه" },
  { id: 2, title: "دوشنبه" },
  { id: 3, title: "سه‌شنبه" },
  { id: 4, title: "چهارشنبه" },
  { id: 5, title: "پنج‌شنبه" },
  { id: 6, title: "جمعه" },
];

// ======================================
// تبدیل عدد به رقم فارسی
// ======================================
function formatNumber(number) {
  return new Intl.NumberFormat("fa-IR").format(number);
}

// ======================================
// نمایش تاریخ و ساعت به فارسی
// ======================================
function formatAppointmentDate(date) {
  return new Intl.DateTimeFormat("fa-IR", {
    timeZone: "Asia/Tehran",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(date));
}

// ======================================
// نمایش فقط ساعت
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
// پنل اختصاصی پزشک
// ======================================
export default async function DoctorPanelPage({
  searchParams,
}) {
  // دریافت Session کاربر واردشده
  const session = await auth();

  // دریافت پیام احتمالی
  const params = await searchParams;

  const message = String(
    params?.message || ""
  ).trim();

  // --------------------------------------
  // فقط پزشک اجازه ورود به این صفحه را دارد.
  // --------------------------------------
  if (session?.user?.role !== "DOCTOR") {
    redirect("/login");
  }

  // دریافت شناسه پزشک مرتبط با حساب واردشده
  const doctorId = Number(session.user.doctorId);

  // بررسی اعتبار شناسه پزشک
  if (!Number.isInteger(doctorId) || doctorId <= 0) {
    redirect("/login");
  }

  // --------------------------------------
  // محاسبه ابتدا و انتهای امروز در منطقه تهران
  // --------------------------------------
  const today = getDateInTehran();

  const tomorrow = getNextDateInput(today);

  const startOfToday = zonedDateTimeToUtc(
    today,
    "00:00"
  );

  const startOfTomorrow = zonedDateTimeToUtc(
    tomorrow,
    "00:00"
  );

  // --------------------------------------
  // دریافت اطلاعات پزشک و نوبت‌های خودش
  // --------------------------------------
  const [
    doctor,
    todayAppointments,
    upcomingAppointments,
  ] = await Promise.all([
    prisma.doctor.findUnique({
      where: {
        id: doctorId,
      },

      include: {
        availabilities: {
          orderBy: {
            dayOfWeek: "asc",
          },
        },
      },
    }),

    prisma.appointment.findMany({
      where: {
        doctorId,

        appointmentDate: {
          gte: startOfToday,
          lt: startOfTomorrow,
        },
      },

      include: {
        patient: {
          select: {
            id: true,
            name: true,
            phone: true,
          },
        },
      },

      orderBy: {
        appointmentDate: "asc",
      },
    }),

    prisma.appointment.findMany({
      where: {
        doctorId,

        appointmentDate: {
          gte: startOfToday,
        },
      },

      include: {
        patient: {
          select: {
            id: true,
            name: true,
            phone: true,
          },
        },
      },

      orderBy: {
        appointmentDate: "asc",
      },

      take: 8,
    }),
  ]);

  // اگر پزشک حذف شده یا ارتباط حساب درست نیست
  if (!doctor) {
    redirect("/login");
  }

  // --------------------------------------
  // محاسبه آمار نوبت‌های امروز
  // --------------------------------------
  const activeTodayAppointments =
    todayAppointments.filter((appointment) =>
      activeStatuses.includes(appointment.status)
    );

  const completedTodayAppointments =
    todayAppointments.filter(
      (appointment) =>
        appointment.status === "انجام شده"
    );

  const canceledTodayAppointments =
    todayAppointments.filter(
      (appointment) =>
        appointment.status === "لغو شده" ||
        appointment.status === "عدم مراجعه"
    );

  // فقط نوبت‌های فعال آینده در این بخش نمایش داده می‌شوند.
  const nextActiveAppointments =
    upcomingAppointments.filter((appointment) =>
      activeStatuses.includes(appointment.status)
    );

  // --------------------------------------
  // ساخت Map برای دسترسی سریع به برنامه هر روز
  // --------------------------------------
  const availabilityMap = new Map(
    doctor.availabilities.map((availability) => [
      availability.dayOfWeek,
      availability,
    ])
  );

  // ======================================
  // تغییر وضعیت نوبت توسط خود پزشک
  // ======================================
  async function updateOwnAppointmentStatus(formData) {
    "use server";

    // دریافت Session دوباره در سمت سرور
    //
    // این بررسی مهم است تا حتی با تغییر دستی فرم،
    // پزشک فقط نوبت خودش را تغییر دهد.
    const currentSession = await auth();

    if (
      currentSession?.user?.role !== "DOCTOR"
    ) {
      redirect("/login");
    }

    const currentDoctorId = Number(
      currentSession.user.doctorId
    );

    if (
      !Number.isInteger(currentDoctorId) ||
      currentDoctorId <= 0
    ) {
      redirect("/login");
    }

    // دریافت شناسه نوبت و وضعیت جدید
    const appointmentId = Number(
      formData.get("appointmentId")
    );

    const status = String(
      formData.get("status") || ""
    ).trim();

    // بررسی اطلاعات فرم
    if (
      !Number.isInteger(appointmentId) ||
      appointmentId <= 0 ||
      !appointmentStatuses.includes(status)
    ) {
      redirect("/doctor-panel?message=invalid-data");
    }

    // --------------------------------------
    // پیدا کردن نوبت فقط در میان نوبت‌های خود پزشک
    // --------------------------------------
    const appointment =
      await prisma.appointment.findFirst({
        where: {
          id: appointmentId,
          doctorId: currentDoctorId,
        },

        select: {
          id: true,
          patientId: true,
        },
      });

    // اگر نوبت متعلق به پزشک نبود یا وجود نداشت
    if (!appointment) {
      redirect("/doctor-panel?message=not-found");
    }

    // ویرایش وضعیت نوبت
    await prisma.appointment.update({
      where: {
        id: appointment.id,
      },

      data: {
        status,
      },
    });

    // تازه‌سازی صفحه‌های وابسته
    revalidatePath("/doctor-panel");
    revalidatePath(`/doctors/${currentDoctorId}`);
    revalidatePath(`/patients/${appointment.patientId}`);
    revalidatePath("/");
    revalidatePath("/appointments");
    revalidatePath("/calendar");
    revalidatePath("/reports");

    // نمایش پیام موفقیت
    redirect("/doctor-panel?message=status-updated");
  }

  return (
    <main
      className="min-h-screen bg-slate-100 p-4 sm:p-6 lg:p-8"
      dir="rtl"
    >
      {/* ======================================
          هدر پنل پزشک
      ====================================== */}
      <header className="relative mb-7 overflow-hidden rounded-[28px] bg-gradient-to-l from-emerald-700 via-teal-600 to-cyan-600 p-6 text-white shadow-xl shadow-emerald-200 sm:p-8 lg:p-10">
        <div className="pointer-events-none absolute -top-24 -left-20 h-72 w-72 rounded-full bg-white/10 blur-2xl" />

        <div className="pointer-events-none absolute -bottom-32 right-1/3 h-80 w-80 rounded-full bg-cyan-200/20 blur-3xl" />

        <div className="relative flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-medium text-emerald-50 backdrop-blur-sm">
              <span className="h-2 w-2 rounded-full bg-lime-300" />
              پنل اختصاصی پزشک
            </span>

            <div className="mt-5 flex items-center gap-4">
              <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-3xl border border-white/20 bg-white/10 text-3xl shadow-lg shadow-emerald-950/20">
                ⚕
              </div>

              <div>
                <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
                  {doctor.name}
                </h1>

                <p className="mt-2 text-sm font-medium text-emerald-100 sm:text-base">
                  {doctor.specialty}
                </p>
              </div>
            </div>

            <p className="mt-5 max-w-xl text-sm leading-7 text-emerald-50 sm:text-base">
              نوبت‌های امروز، برنامه هفتگی و نوبت‌های آینده خودت را از این صفحه مشاهده و مدیریت کن.
            </p>
          </div>

          <div className="rounded-2xl border border-white/20 bg-white/10 p-4 backdrop-blur-sm">
            <p className="text-xs font-medium text-emerald-100">
              تاریخ امروز
            </p>

            <p className="mt-2 text-lg font-extrabold">
              {new Intl.DateTimeFormat("fa-IR", {
                timeZone: "Asia/Tehran",
                dateStyle: "full",
              }).format(new Date())}
            </p>
          </div>
        </div>
      </header>

      {/* ======================================
          پیام‌های سیستم
      ====================================== */}
      {message === "status-updated" && (
        <section className="mb-6 flex items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-lg">
            ✓
          </span>

          <p className="font-bold">
            وضعیت نوبت با موفقیت به‌روزرسانی شد.
          </p>
        </section>
      )}

      {message === "invalid-data" && (
        <section className="mb-6 flex items-center gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-red-100 text-lg">
            !
          </span>

          <p className="font-bold">
            اطلاعات ارسال‌شده معتبر نیست.
          </p>
        </section>
      )}

      {message === "not-found" && (
        <section className="mb-6 flex items-center gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-red-100 text-lg">
            !
          </span>

          <p className="font-bold">
            نوبت موردنظر پیدا نشد یا متعلق به حساب شما نیست.
          </p>
        </section>
      )}

      {/* ======================================
          آمار نوبت‌های امروز
      ====================================== */}
      <section className="mb-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <article className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-l from-slate-600 to-slate-400" />

          <p className="text-sm font-medium text-slate-500">
            همه نوبت‌های امروز
          </p>

          <p className="mt-3 text-4xl font-extrabold text-slate-800">
            {formatNumber(todayAppointments.length)}
          </p>

          <p className="mt-4 text-xs text-slate-500">
            همه نوبت‌های ثبت‌شده در تاریخ امروز.
          </p>
        </article>

        <article className="relative overflow-hidden rounded-2xl border border-blue-100 bg-white p-5 shadow-sm">
          <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-l from-blue-600 to-cyan-400" />

          <p className="text-sm font-medium text-slate-500">
            نوبت‌های فعال امروز
          </p>

          <p className="mt-3 text-4xl font-extrabold text-blue-600">
            {formatNumber(activeTodayAppointments.length)}
          </p>

          <p className="mt-4 text-xs text-slate-500">
            ثبت‌شده، رزرو‌شده و تأییدشده.
          </p>
        </article>

        <article className="relative overflow-hidden rounded-2xl border border-emerald-100 bg-white p-5 shadow-sm">
          <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-l from-emerald-600 to-teal-400" />

          <p className="text-sm font-medium text-slate-500">
            انجام‌شده امروز
          </p>

          <p className="mt-3 text-4xl font-extrabold text-emerald-600">
            {formatNumber(completedTodayAppointments.length)}
          </p>

          <p className="mt-4 text-xs text-slate-500">
            نوبت‌هایی که ویزیت آن‌ها انجام شده است.
          </p>
        </article>

        <article className="relative overflow-hidden rounded-2xl border border-orange-100 bg-white p-5 shadow-sm">
          <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-l from-orange-600 to-amber-400" />

          <p className="text-sm font-medium text-slate-500">
            لغو یا عدم مراجعه
          </p>

          <p className="mt-3 text-4xl font-extrabold text-orange-600">
            {formatNumber(canceledTodayAppointments.length)}
          </p>

          <p className="mt-4 text-xs text-slate-500">
            وضعیت‌های بدون انجام ویزیت.
          </p>
        </article>
      </section>

      {/* ======================================
          نوبت‌های امروز
      ====================================== */}
      <section className="mb-8">
        <div className="mb-5">
          <p className="text-sm font-bold text-emerald-600">
            برنامه روزانه پزشک
          </p>

          <h2 className="mt-1 text-2xl font-extrabold text-slate-900">
            نوبت‌های امروز
          </h2>

          <p className="mt-2 text-sm text-slate-500">
            در این بخش فقط نوبت‌های مربوط به حساب خودت نمایش داده می‌شوند.
          </p>
        </div>

        {todayAppointments.length === 0 ? (
          <article className="rounded-[24px] border border-dashed border-slate-300 bg-white p-10 text-center shadow-sm">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-emerald-50 text-3xl">
              🗓️
            </div>

            <h3 className="mt-5 text-xl font-extrabold text-slate-900">
              امروز نوبتی ثبت نشده است
            </h3>

            <p className="mt-2 text-sm leading-7 text-slate-500">
              در صورت ثبت نوبت جدید توسط منشی، اطلاعات آن در همین بخش نمایش داده می‌شود.
            </p>
          </article>
        ) : (
          <div className="grid gap-4">
            {todayAppointments.map((appointment) => (
              <article
                key={appointment.id}
                className="overflow-hidden rounded-[24px] border border-slate-200 bg-white shadow-sm"
              >
                <div className="flex flex-col gap-5 p-5 lg:flex-row lg:items-center lg:justify-between">
                  <div className="flex min-w-0 items-start gap-4">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-100 text-xl">
                      🧑
                    </div>

                    <div className="min-w-0">
                      <p className="text-xs font-medium text-slate-500">
                        بیمار
                      </p>

                      <p className="mt-1 text-lg font-extrabold text-slate-900">
                        {appointment.patient.name}
                      </p>

                      <p
                        className="mt-1 text-sm text-slate-500"
                        dir="ltr"
                      >
                        {appointment.patient.phone}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <div className="rounded-xl bg-slate-100 px-4 py-3">
                      <p className="text-xs text-slate-500">
                        ساعت نوبت
                      </p>

                      <p className="mt-1 text-sm font-extrabold text-slate-800">
                        {formatAppointmentTime(
                          appointment.appointmentDate
                        )}
                      </p>
                    </div>

                    <span
                      className={`rounded-full border px-3 py-2 text-xs font-bold ${getStatusClass(
                        appointment.status
                      )}`}
                    >
                      {appointment.status}
                    </span>
                  </div>

                  {/* تغییر وضعیت فقط برای نوبت خود پزشک */}
                  <form
                    action={updateOwnAppointmentStatus}
                    className="flex flex-col gap-2 sm:flex-row"
                  >
                    <input
                      type="hidden"
                      name="appointmentId"
                      value={appointment.id}
                    />

                    <select
                      name="status"
                      defaultValue={appointment.status}
                      className="rounded-xl border border-slate-300 bg-white px-3 py-3 text-sm font-bold text-slate-800 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
                    >
                      {appointmentStatuses.map((status) => (
                        <option key={status} value={status}>
                          {status}
                        </option>
                      ))}
                    </select>

                    <button
                      type="submit"
                      className="rounded-xl bg-emerald-600 px-4 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-700"
                    >
                      ذخیره وضعیت
                    </button>
                  </form>
                </div>

                {appointment.notes && (
                  <div className="border-t border-slate-100 bg-slate-50 px-5 py-3">
                    <p className="text-xs text-slate-500">
                      توضیحات نوبت
                    </p>

                    <p className="mt-1 text-sm leading-7 text-slate-700">
                      {appointment.notes}
                    </p>
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
      </section>

      {/* ======================================
          برنامه کاری و نوبت‌های آینده
      ====================================== */}
      <section className="grid gap-6 xl:grid-cols-[0.95fr_1.05fr]">
        {/* برنامه کاری پزشک */}
        <article className="overflow-hidden rounded-[26px] border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-100 bg-gradient-to-l from-slate-50 to-white p-5">
            <p className="text-sm font-bold text-emerald-600">
              برنامه کاری ثبت‌شده
            </p>

            <h2 className="mt-1 text-xl font-extrabold text-slate-900">
              برنامه هفتگی شما
            </h2>
          </div>

          <div className="grid gap-3 p-5">
            {weekDays.map((day) => {
              const availability = availabilityMap.get(day.id);

              const isActive =
                availability?.isActive || false;

              return (
                <div
                  key={day.id}
                  className={`flex items-center justify-between rounded-2xl border p-4 ${
                    isActive
                      ? "border-emerald-100 bg-emerald-50"
                      : "border-slate-200 bg-slate-50"
                  }`}
                >
                  <div>
                    <p className="font-extrabold text-slate-800">
                      {day.title}
                    </p>

                    <p
                      className={`mt-1 text-xs font-bold ${
                        isActive
                          ? "text-emerald-700"
                          : "text-slate-500"
                      }`}
                    >
                      {isActive
                        ? "فعال برای ویزیت"
                        : "تعطیل"}
                    </p>
                  </div>

                  {isActive ? (
                    <div className="text-left">
                      <p className="text-sm font-extrabold text-slate-800">
                        {availability.startTime} تا{" "}
                        {availability.endTime}
                      </p>

                      <p className="mt-1 text-xs text-slate-500">
                        هر نوبت{" "}
                        {formatNumber(
                          availability.slotMinutes
                        )}{" "}
                        دقیقه
                      </p>
                    </div>
                  ) : (
                    <span className="rounded-full bg-slate-200 px-3 py-1.5 text-xs font-bold text-slate-500">
                      بدون برنامه
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </article>

        {/* نوبت‌های آینده */}
        <article className="overflow-hidden rounded-[26px] border border-slate-200 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-100 bg-gradient-to-l from-slate-50 to-white p-5">
            <div>
              <p className="text-sm font-bold text-indigo-600">
                برنامه آینده
              </p>

              <h2 className="mt-1 text-xl font-extrabold text-slate-900">
                نزدیک‌ترین نوبت‌های فعال
              </h2>
            </div>

            <span className="rounded-full bg-indigo-50 px-3 py-1.5 text-xs font-bold text-indigo-700">
              {formatNumber(nextActiveAppointments.length)} مورد
            </span>
          </div>

          {nextActiveAppointments.length === 0 ? (
            <div className="p-10 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-50 text-2xl">
                ◷
              </div>

              <p className="mt-4 text-sm font-bold text-slate-700">
                نوبت فعال آینده‌ای وجود ندارد.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {nextActiveAppointments.map((appointment) => (
                <div
                  key={appointment.id}
                  className="flex items-center justify-between gap-4 p-5"
                >
                  <div className="min-w-0">
                    <p className="truncate font-extrabold text-slate-800">
                      {appointment.patient.name}
                    </p>

                    <p className="mt-1 text-xs text-slate-500">
                      {formatAppointmentDate(
                        appointment.appointmentDate
                      )}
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
              ))}
            </div>
          )}
        </article>
      </section>

      {/* ======================================
          توضیح محدودیت پنل پزشک
      ====================================== */}
      <section className="mt-8 rounded-2xl border border-blue-100 bg-blue-50 p-5 text-sm leading-7 text-blue-800">
        <p className="font-extrabold">
          محدوده دسترسی پزشک
        </p>

        <p className="mt-2">
          در این نسخه، پزشک فقط نوبت‌ها و برنامه کاری مربوط به خودش را مشاهده می‌کند و فقط اجازه تغییر وضعیت نوبت‌های خودش را دارد.
        </p>
      </section>
    </main>
  );
}