import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "../../../lib/prisma";

// ======================================
// وضعیت‌های فعال نوبت
// ======================================
const activeStatuses = [
  "ثبت شده",
  "رزرو شده",
  "تأیید شده",
];

// ======================================
// تبدیل عدد به رقم فارسی
// ======================================
function formatNumber(number) {
  return new Intl.NumberFormat("fa-IR").format(number);
}

// ======================================
// تبدیل تاریخ و ساعت به فرمت فارسی
// ======================================
function formatAppointmentDate(date) {
  return new Intl.DateTimeFormat("fa-IR", {
    timeZone: "Asia/Tehran",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(date));
}

// ======================================
// تبدیل تاریخ ثبت بیمار به فرمت فارسی
// ======================================
function formatSimpleDate(date) {
  return new Intl.DateTimeFormat("fa-IR", {
    timeZone: "Asia/Tehran",
    dateStyle: "medium",
  }).format(new Date(date));
}

// ======================================
// رنگ وضعیت نوبت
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
// صفحه پرونده بیمار
// ======================================
export default async function PatientProfilePage({ params }) {
  // در Next.js جدید، params ممکن است Promise باشد.
  const { id } = await params;

  // تبدیل شناسه آدرس به عدد
  const patientId = Number(id);

  // بررسی معتبر بودن شناسه
  if (!Number.isInteger(patientId) || patientId <= 0) {
    notFound();
  }

  // ======================================
  // دریافت بیمار و تمام نوبت‌های او
  // ======================================
  const patient = await prisma.patient.findUnique({
    where: {
      id: patientId,
    },

    include: {
      appointments: {
        include: {
          doctor: {
            select: {
              id: true,
              name: true,
              specialty: true,
            },
          },
        },

        // جدیدترین نوبت‌ها ابتدا نمایش داده می‌شوند.
        orderBy: {
          appointmentDate: "desc",
        },
      },
    },
  });

  // اگر بیمار وجود نداشته باشد
  if (!patient) {
    notFound();
  }

  // ======================================
  // محاسبه آمار پرونده بیمار
  // ======================================
  const totalAppointments = patient.appointments.length;

  const activeAppointments = patient.appointments.filter(
    (appointment) =>
      activeStatuses.includes(appointment.status)
  );

  const completedAppointments = patient.appointments.filter(
    (appointment) =>
      appointment.status === "انجام شده"
  );

  const canceledAppointments = patient.appointments.filter(
    (appointment) =>
      appointment.status === "لغو شده"
  );

  const noShowAppointments = patient.appointments.filter(
    (appointment) =>
      appointment.status === "عدم مراجعه"
  );

  // نوبت‌های آینده بیمار
  const now = new Date();

  const upcomingAppointments = patient.appointments.filter(
    (appointment) =>
      activeStatuses.includes(appointment.status) &&
      new Date(appointment.appointmentDate) >= now
  );

  // تعداد پزشک‌هایی که بیمار نزد آن‌ها نوبت داشته است.
  const uniqueDoctorsCount = new Set(
    patient.appointments.map(
      (appointment) => appointment.doctor.id
    )
  ).size;

  return (
    <main
      className="min-h-screen bg-slate-100 p-4 sm:p-6 lg:p-8"
      dir="rtl"
    >
      {/* ======================================
          هدر اصلی پرونده بیمار
      ====================================== */}
      <header className="relative mb-7 overflow-hidden rounded-[28px] bg-gradient-to-l from-emerald-700 via-teal-600 to-cyan-600 p-6 text-white shadow-xl shadow-emerald-200 sm:p-8 lg:p-10">
        {/* المان‌های تزئینی پس‌زمینه */}
        <div className="pointer-events-none absolute -top-24 -left-20 h-72 w-72 rounded-full bg-white/10 blur-2xl" />

        <div className="pointer-events-none absolute -bottom-32 right-1/3 h-80 w-80 rounded-full bg-cyan-200/20 blur-3xl" />

        <div className="pointer-events-none absolute left-14 top-10 hidden h-20 w-20 rotate-12 rounded-3xl border border-white/20 bg-white/10 lg:block" />

        <div className="relative flex flex-col gap-7 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <div className="flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-medium text-emerald-50 backdrop-blur-sm">
                <span className="h-2 w-2 rounded-full bg-lime-300" />
                پرونده بیمار
              </span>

              <span className="rounded-full bg-white/15 px-3 py-1.5 text-xs font-medium text-emerald-50">
                {formatNumber(totalAppointments)} نوبت ثبت‌شده
              </span>
            </div>

            <div className="mt-5 flex items-center gap-4">
              <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-3xl border border-white/20 bg-white/10 text-3xl shadow-lg shadow-emerald-950/20">
                🧑
              </div>

              <div>
                <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
                  {patient.name}
                </h1>

                <p className="mt-2 text-sm font-medium text-emerald-100 sm:text-base">
                  پرونده ثبت‌شده در سامانه مطب
                </p>
              </div>
            </div>

            <p className="mt-5 max-w-xl text-sm leading-7 text-emerald-50 sm:text-base">
              اطلاعات شخصی، آمار مراجعات، نوبت‌های آینده و تاریخچه
              کامل نوبت‌های این بیمار را از همین صفحه مشاهده و مدیریت کن.
            </p>
          </div>

          {/* دکمه‌های صفحه */}
          <div className="flex flex-wrap gap-3">
            <Link
              href="/appointments/new"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-bold text-emerald-700 shadow-lg shadow-emerald-950/20 transition hover:-translate-y-0.5 hover:bg-emerald-50"
            >
              <span className="text-lg leading-none">+</span>
              ثبت نوبت
            </Link>

            <Link
              href={`/patients/${patient.id}/edit`}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/25 bg-white/10 px-5 py-3 text-sm font-bold text-white backdrop-blur-sm transition hover:-translate-y-0.5 hover:bg-white/20"
            >
              <span>✎</span>
              ویرایش بیمار
            </Link>

            <Link
              href="/patients"
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/25 bg-white/10 px-5 py-3 text-sm font-bold text-white backdrop-blur-sm transition hover:-translate-y-0.5 hover:bg-white/20"
            >
              <span>→</span>
              بازگشت
            </Link>
          </div>
        </div>
      </header>

      {/* ======================================
          اطلاعات اصلی و آمار بیمار
      ====================================== */}
      <section className="mb-9 grid gap-5 xl:grid-cols-[1.15fr_0.85fr]">
        {/* کارت اطلاعات شخصی */}
        <article className="overflow-hidden rounded-[26px] border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-100 bg-gradient-to-l from-slate-50 to-white p-5 sm:p-6">
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-100 text-xl">
                👤
              </div>

              <div>
                <p className="text-sm font-bold text-emerald-600">
                  اطلاعات بیمار
                </p>

                <h2 className="mt-1 text-xl font-extrabold text-slate-900">
                  مشخصات و اطلاعات تماس
                </h2>

                <p className="mt-1 text-sm text-slate-500">
                  اطلاعات اصلی ثبت‌شده در پرونده بیمار.
                </p>
              </div>
            </div>
          </div>

          <div className="p-5 sm:p-6">
            <div className="grid gap-4 sm:grid-cols-2">
              {/* شماره تماس */}
              <div className="rounded-2xl border border-slate-100 bg-slate-50 p-4">
                <div className="flex items-center gap-2">
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-100 text-sm">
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
                  {patient.phone}
                </p>
              </div>

              {/* کد ملی */}
              <div className="rounded-2xl border border-slate-100 bg-slate-50 p-4">
                <div className="flex items-center gap-2">
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-cyan-100 text-sm">
                    #
                  </span>

                  <p className="text-xs font-medium text-slate-500">
                    کد ملی
                  </p>
                </div>

                <p
                  className="mt-3 text-sm font-extrabold text-slate-800"
                  dir="ltr"
                >
                  {patient.nationalCode}
                </p>
              </div>

              {/* تاریخ ثبت پرونده */}
              <div className="rounded-2xl border border-slate-100 bg-slate-50 p-4">
                <div className="flex items-center gap-2">
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-violet-100 text-sm">
                    +
                  </span>

                  <p className="text-xs font-medium text-slate-500">
                    تاریخ ثبت پرونده
                  </p>
                </div>

                <p className="mt-3 text-sm font-extrabold text-slate-800">
                  {formatSimpleDate(patient.createdAt)}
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
                  {formatSimpleDate(patient.updatedAt)}
                </p>
              </div>
            </div>

            <div className="mt-5 flex flex-wrap gap-3 border-t border-slate-100 pt-5">
              <Link
                href={`/patients/${patient.id}/edit`}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white shadow-lg shadow-emerald-200 transition hover:-translate-y-0.5 hover:bg-emerald-700"
              >
                <span>✎</span>
                ویرایش اطلاعات بیمار
              </Link>

              <Link
                href={`/appointments?patientId=${patient.id}`}
                className="inline-flex items-center gap-2 rounded-xl bg-slate-100 px-4 py-2.5 text-sm font-bold text-slate-700 transition hover:bg-slate-200"
              >
                <span>◷</span>
                همه نوبت‌ها
              </Link>
            </div>
          </div>
        </article>

        {/* خلاصه وضعیت بیمار */}
        <article className="relative overflow-hidden rounded-[26px] bg-gradient-to-br from-emerald-700 via-teal-700 to-cyan-700 p-6 text-white shadow-xl shadow-emerald-200">
          <div className="pointer-events-none absolute -left-16 -top-16 h-48 w-48 rounded-full bg-white/10 blur-2xl" />

          <div className="pointer-events-none absolute -bottom-20 right-1/3 h-48 w-48 rounded-full bg-lime-300/20 blur-3xl" />

          <div className="relative">
            <p className="text-sm font-bold text-emerald-100">
              خلاصه پرونده بیمار
            </p>

            <div className="mt-3 flex items-end gap-3">
              <p className="text-5xl font-extrabold">
                {formatNumber(totalAppointments)}
              </p>

              <p className="pb-1 text-sm text-emerald-100">
                نوبت ثبت‌شده
              </p>
            </div>

            <div className="mt-7 grid grid-cols-2 gap-3">
              <div className="rounded-2xl border border-white/10 bg-white/10 p-4 backdrop-blur-sm">
                <p className="text-xs text-emerald-100">
                  نوبت فعال
                </p>

                <p className="mt-2 text-2xl font-extrabold">
                  {formatNumber(activeAppointments.length)}
                </p>
              </div>

              <div className="rounded-2xl border border-white/10 bg-white/10 p-4 backdrop-blur-sm">
                <p className="text-xs text-emerald-100">
                  نوبت آینده
                </p>

                <p className="mt-2 text-2xl font-extrabold">
                  {formatNumber(upcomingAppointments.length)}
                </p>
              </div>

              <div className="rounded-2xl border border-white/10 bg-white/10 p-4 backdrop-blur-sm">
                <p className="text-xs text-emerald-100">
                  انجام‌شده
                </p>

                <p className="mt-2 text-2xl font-extrabold">
                  {formatNumber(completedAppointments.length)}
                </p>
              </div>

              <div className="rounded-2xl border border-white/10 bg-white/10 p-4 backdrop-blur-sm">
                <p className="text-xs text-emerald-100">
                  پزشک‌های مراجعه‌شده
                </p>

                <p className="mt-2 text-2xl font-extrabold">
                  {formatNumber(uniqueDoctorsCount)}
                </p>
              </div>
            </div>

            <div className="mt-6 rounded-2xl border border-white/10 bg-white/10 p-4 text-sm leading-7 text-emerald-50 backdrop-blur-sm">
              لغوشده یا عدم مراجعه:{" "}
              <span className="font-extrabold">
                {formatNumber(
                  canceledAppointments.length +
                    noShowAppointments.length
                )}
              </span>
            </div>
          </div>
        </article>
      </section>

      {/* ======================================
          عنوان تاریخچه نوبت‌ها
      ====================================== */}
      <section className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-bold text-emerald-600">
            سوابق مراجعه بیمار
          </p>

          <h2 className="mt-1 text-2xl font-extrabold text-slate-900">
            تاریخچه نوبت‌ها
          </h2>

          <p className="mt-2 text-sm text-slate-500">
            {formatNumber(totalAppointments)} نوبت به ترتیب جدیدترین تاریخ
            نمایش داده می‌شود.
          </p>
        </div>

        {patient.appointments.length > 0 && (
          <Link
            href={`/appointments?patientId=${patient.id}`}
            className="inline-flex w-fit items-center gap-2 text-sm font-bold text-emerald-600 transition hover:text-emerald-800"
          >
            مشاهده همه نوبت‌ها
            <span>←</span>
          </Link>
        )}
      </section>

      {/* ======================================
          حالت خالی تاریخچه نوبت‌ها
      ====================================== */}
      {patient.appointments.length === 0 ? (
        <section className="rounded-[26px] border border-dashed border-slate-300 bg-white p-10 text-center shadow-sm sm:p-14">
          <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-3xl bg-emerald-50 text-4xl">
            📅
          </div>

          <h3 className="mt-6 text-2xl font-extrabold text-slate-900">
            هنوز نوبتی برای این بیمار ثبت نشده است
          </h3>

          <p className="mx-auto mt-3 max-w-lg text-sm leading-7 text-slate-500">
            با ثبت اولین نوبت، سوابق مراجعه و اطلاعات مرتبط با پزشک در همین
            بخش نمایش داده می‌شود.
          </p>

          <Link
            href="/appointments/new"
            className="mt-7 inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-sm font-bold text-white shadow-lg shadow-emerald-200 transition hover:-translate-y-0.5 hover:bg-emerald-700"
          >
            <span className="text-lg">+</span>
            ثبت اولین نوبت
          </Link>
        </section>
      ) : (
        <>
          {/* ======================================
              نمایش کارت‌ها در موبایل
          ====================================== */}
          <section className="grid gap-4 md:hidden">
            {patient.appointments.map((appointment) => (
              <article
                key={appointment.id}
                className="relative overflow-hidden rounded-[24px] border border-slate-200 bg-white p-5 shadow-sm"
              >
                <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-l from-emerald-600 via-teal-500 to-cyan-400" />

                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-xs text-slate-500">
                      پزشک
                    </p>

                    <Link
                      href={`/doctors/${appointment.doctor.id}`}
                      className="mt-1 block text-lg font-extrabold text-slate-900 transition hover:text-emerald-700"
                    >
                      {appointment.doctor.name}
                    </Link>

                    <p className="mt-1 text-sm font-medium text-emerald-700">
                      {appointment.doctor.specialty}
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
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-sm">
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
                    href={`/doctors/${appointment.doctor.id}`}
                    className="inline-flex items-center gap-2 rounded-lg bg-emerald-50 px-4 py-2 text-sm font-bold text-emerald-700 transition hover:bg-emerald-100"
                  >
                    <span>👨‍⚕️</span>
                    پرونده پزشک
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
              جدول تاریخچه در دسکتاپ
          ====================================== */}
          <section className="hidden overflow-hidden rounded-[24px] border border-slate-200 bg-white shadow-sm md:block">
            <div className="flex items-center justify-between border-b border-slate-100 bg-gradient-to-l from-slate-50 to-white px-6 py-4">
              <p className="text-sm font-bold text-slate-700">
                نوبت‌های ثبت‌شده بیمار
              </p>

              <span className="rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-700">
                {formatNumber(totalAppointments)} مورد
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="min-w-[1050px] w-full text-right">
                <thead className="bg-slate-50 text-sm text-slate-500">
                  <tr>
                    <th className="px-6 py-4 font-bold">
                      پزشک
                    </th>

                    <th className="px-6 py-4 font-bold">
                      تخصص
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
                  {patient.appointments.map((appointment) => (
                    <tr
                      key={appointment.id}
                      className="transition hover:bg-emerald-50/40"
                    >
                      {/* پزشک */}
                      <td className="px-6 py-5">
                        <div className="flex items-center gap-3">
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-100 text-lg">
                            👨‍⚕️
                          </div>

                          <Link
                            href={`/doctors/${appointment.doctor.id}`}
                            className="font-bold text-slate-900 transition hover:text-emerald-700"
                          >
                            {appointment.doctor.name}
                          </Link>
                        </div>
                      </td>

                      {/* تخصص */}
                      <td className="px-6 py-5 text-sm font-medium text-emerald-700">
                        {appointment.doctor.specialty}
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
                            href={`/doctors/${appointment.doctor.id}`}
                            className="inline-flex items-center gap-2 rounded-lg bg-emerald-50 px-3 py-2 text-sm font-bold text-emerald-700 transition hover:bg-emerald-100"
                          >
                            <span>👨‍⚕️</span>
                            پزشک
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
          </section>
        </>
      )}

      {/* ======================================
          بازگشت به لیست بیماران
      ====================================== */}
      <div className="mt-8">
        <Link
          href="/patients"
          className="inline-flex items-center gap-2 text-sm font-bold text-slate-600 transition hover:text-emerald-700"
        >
          <span>→</span>
          بازگشت به فهرست بیماران
        </Link>
      </div>
    </main>
  );
}