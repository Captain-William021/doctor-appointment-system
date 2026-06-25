import Link from "next/link";
import { prisma } from "../../lib/prisma";
import {
  getDateInTehran,
  getNextDateInput,
  getTimeInTehran,
  isValidDateInput,
  zonedDateTimeToUtc,
} from "../../lib/appointment-utils";

// ======================================
// وضعیت‌هایی که نوبت فعال محسوب می‌شوند
// ======================================
const activeStatuses = [
  "ثبت شده",
  "رزرو شده",
  "تأیید شده",
];

// ======================================
// ساخت تاریخ روز قبل
//
// نمونه:
// 2026-06-23 => 2026-06-22
// ======================================
function getPreviousDateInput(dateInput) {
  const [year, month, day] = dateInput.split("-").map(Number);

  const date = new Date(Date.UTC(year, month - 1, day - 1));

  return `${date.getUTCFullYear()}-${String(
    date.getUTCMonth() + 1
  ).padStart(2, "0")}-${String(date.getUTCDate()).padStart(
    2,
    "0"
  )}`;
}

// ======================================
// تبدیل عدد به رقم فارسی
// ======================================
function formatNumber(number) {
  return new Intl.NumberFormat("fa-IR").format(number);
}

// ======================================
// نمایش تاریخ انتخاب‌شده به فارسی
// ======================================
function formatSelectedDate(dateInput) {
  // ساعت 12 ظهر انتخاب شده تا هنگام تبدیل منطقه زمانی،
  // تاریخ به روز قبلی یا بعدی منتقل نشود.
  const date = zonedDateTimeToUtc(dateInput, "12:00");

  return new Intl.DateTimeFormat("fa-IR", {
    timeZone: "Asia/Tehran",
    dateStyle: "full",
  }).format(date);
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
// ساخت آدرس صفحه تقویم
//
// با تغییر تاریخ، فیلتر پزشک حفظ می‌شود.
// ======================================
function buildCalendarUrl(date, doctorId) {
  const params = new URLSearchParams();

  params.set("date", date);

  if (doctorId) {
    params.set("doctorId", String(doctorId));
  }

  return `/calendar?${params.toString()}`;
}

// ======================================
// صفحه تقویم روزانه نوبت‌ها
// ======================================
export default async function CalendarPage({ searchParams }) {
  // در Next.js جدید searchParams ممکن است Promise باشد.
  const params = await searchParams;

  // تاریخ امروز بر اساس منطقه زمانی تهران
  const today = getDateInTehran(new Date());

  // دریافت تاریخ از URL
  const requestedDate = String(params?.date || "").trim();

  // فقط تاریخ معتبر قبول می‌شود.
  const selectedDate = isValidDateInput(requestedDate)
    ? requestedDate
    : today;

  // دریافت شناسه پزشک برای فیلتر
  const selectedDoctorId = Number(params?.doctorId);

  const validDoctorId =
    Number.isInteger(selectedDoctorId) &&
    selectedDoctorId > 0;

  // ======================================
  // ساخت بازه زمانی روز انتخاب‌شده
  //
  // از ساعت 00:00 همان روز
  // تا ساعت 00:00 روز بعد
  // ======================================
  const startOfDay = zonedDateTimeToUtc(
    selectedDate,
    "00:00"
  );

  const endOfDay = zonedDateTimeToUtc(
    getNextDateInput(selectedDate),
    "00:00"
  );

  // ======================================
  // شرط دریافت نوبت‌ها
  // ======================================
  const appointmentsWhere = {
    appointmentDate: {
      gte: startOfDay,
      lt: endOfDay,
    },
  };

  // اگر پزشک مشخص شده باشد،
  // فقط نوبت‌های همان پزشک نمایش داده می‌شوند.
  if (validDoctorId) {
    appointmentsWhere.doctorId = selectedDoctorId;
  }

  // ======================================
  // دریافت هم‌زمان پزشکان و نوبت‌های روز
  // ======================================
  const [doctors, appointments] = await Promise.all([
    prisma.doctor.findMany({
      select: {
        id: true,
        name: true,
        specialty: true,
      },

      orderBy: {
        name: "asc",
      },
    }),

    prisma.appointment.findMany({
      where: appointmentsWhere,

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

      // نوبت‌ها به ترتیب ساعت نمایش داده می‌شوند.
      orderBy: {
        appointmentDate: "asc",
      },
    }),
  ]);

  // ======================================
  // پزشک انتخاب‌شده
  //
  // برای نمایش در سربرگ و خلاصه فیلتر
  // ======================================
  const selectedDoctor = validDoctorId
    ? doctors.find(
        (doctor) => doctor.id === selectedDoctorId
      )
    : null;

  // ======================================
  // آمار نوبت‌های روز انتخاب‌شده
  // ======================================
  const activeAppointments = appointments.filter(
    (appointment) =>
      activeStatuses.includes(appointment.status)
  );

  const completedAppointments = appointments.filter(
    (appointment) =>
      appointment.status === "انجام شده"
  );

  const canceledAppointments = appointments.filter(
    (appointment) =>
      appointment.status === "لغو شده"
  );

  const noShowAppointments = appointments.filter(
    (appointment) =>
      appointment.status === "عدم مراجعه"
  );

  // آدرس روز قبل و روز بعد
  const previousDayUrl = buildCalendarUrl(
    getPreviousDateInput(selectedDate),
    validDoctorId ? selectedDoctorId : null
  );

  const nextDayUrl = buildCalendarUrl(
    getNextDateInput(selectedDate),
    validDoctorId ? selectedDoctorId : null
  );

  const todayUrl = buildCalendarUrl(
    today,
    validDoctorId ? selectedDoctorId : null
  );

  return (
    <main
      className="min-h-screen bg-slate-100 p-4 sm:p-6 lg:p-8"
      dir="rtl"
    >
      {/* ======================================
          هدر اصلی تقویم
      ====================================== */}
      <header className="relative mb-7 overflow-hidden rounded-[28px] bg-gradient-to-l from-cyan-700 via-sky-600 to-indigo-500 p-6 text-white shadow-xl shadow-sky-200 sm:p-8 lg:p-10">
        {/* المان‌های تزئینی */}
        <div className="pointer-events-none absolute -top-28 -left-20 h-72 w-72 rounded-full bg-white/10 blur-2xl" />

        <div className="pointer-events-none absolute -bottom-32 right-1/3 h-80 w-80 rounded-full bg-cyan-200/20 blur-3xl" />

        <div className="pointer-events-none absolute left-14 top-10 hidden h-20 w-20 rotate-12 rounded-3xl border border-white/20 bg-white/10 lg:block" />

        <div className="relative flex flex-col gap-7 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <div className="flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-medium text-sky-50 backdrop-blur-sm">
                <span className="h-2 w-2 rounded-full bg-emerald-300" />
                برنامه روزانه مطب
              </span>

              {selectedDoctor && (
                <span className="rounded-full bg-white/15 px-3 py-1.5 text-xs font-medium text-sky-50">
                  {selectedDoctor.name}
                </span>
              )}
            </div>

            <h1 className="mt-5 text-3xl font-extrabold tracking-tight sm:text-4xl lg:text-5xl">
              تقویم روزانه نوبت‌ها
            </h1>

            <p className="mt-4 max-w-xl text-sm leading-7 text-sky-50 sm:text-base">
              برنامه نوبت‌های روز انتخاب‌شده را بررسی کن، بین روزها
              جابه‌جا شو و مستقیماً به پرونده بیمار یا صفحه ویرایش
              نوبت برو.
            </p>
          </div>

          <Link
            href="/appointments/new"
            className="inline-flex w-fit items-center justify-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-bold text-sky-700 shadow-lg shadow-sky-900/20 transition hover:-translate-y-0.5 hover:bg-sky-50"
          >
            <span className="text-lg leading-none">+</span>
            ثبت نوبت جدید
          </Link>
        </div>
      </header>

      {/* ======================================
          انتخاب تاریخ و پزشک
      ====================================== */}
      <section className="relative mb-8 overflow-hidden rounded-[24px] border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        {/* تزئین پس‌زمینه */}
        <div className="pointer-events-none absolute -left-16 -top-16 h-48 w-48 rounded-full bg-sky-50 blur-2xl" />

        <div className="relative">
          <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-sky-100 text-xl">
                🗓️
              </div>

              <div>
                <p className="text-sm font-bold text-sky-600">
                  انتخاب برنامه روز
                </p>

                <h2 className="mt-1 text-xl font-extrabold text-slate-900">
                  تاریخ و پزشک موردنظر
                </h2>

                <p className="mt-1 text-sm text-slate-500">
                  برای نمایش برنامه، تاریخ و در صورت نیاز پزشک را انتخاب کن.
                </p>
              </div>
            </div>

            <span className="w-fit rounded-full bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-600">
              {selectedDoctor
                ? `برنامه ${selectedDoctor.name}`
                : "برنامه همه پزشکان"}
            </span>
          </div>

          <form method="GET">
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-[1fr_1fr_auto] xl:items-end">
              {/* انتخاب تاریخ */}
              <div>
                <label
                  htmlFor="date"
                  className="mb-2 block text-sm font-bold text-slate-700"
                >
                  تاریخ موردنظر
                </label>

                <input
                  id="date"
                  name="date"
                  type="date"
                  defaultValue={selectedDate}
                  className="w-full rounded-xl border border-slate-300 bg-white p-3 text-sm text-slate-800 outline-none transition focus:border-sky-500 focus:ring-2 focus:ring-sky-100"
                />
              </div>

              {/* انتخاب پزشک */}
              <div>
                <label
                  htmlFor="doctorId"
                  className="mb-2 block text-sm font-bold text-slate-700"
                >
                  پزشک
                </label>

                <select
                  id="doctorId"
                  name="doctorId"
                  defaultValue={
                    validDoctorId
                      ? String(selectedDoctorId)
                      : ""
                  }
                  className="w-full rounded-xl border border-slate-300 bg-white p-3 text-sm text-slate-800 outline-none transition focus:border-sky-500 focus:ring-2 focus:ring-sky-100"
                >
                  <option value="">همه پزشکان</option>

                  {doctors.map((doctor) => (
                    <option
                      key={doctor.id}
                      value={doctor.id}
                    >
                      {doctor.name} - {doctor.specialty}
                    </option>
                  ))}
                </select>
              </div>

              {/* دکمه نمایش */}
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-sky-600 px-6 py-3 text-sm font-bold text-white shadow-lg shadow-sky-200 transition hover:-translate-y-0.5 hover:bg-sky-700"
              >
                <span>🔎</span>
                نمایش برنامه
              </button>
            </div>
          </form>

          {/* ======================================
              دکمه‌های جابه‌جایی بین روزها
          ====================================== */}
          <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-slate-100 pt-5">
            <Link
              href={previousDayUrl}
              className="inline-flex items-center gap-2 rounded-xl bg-slate-100 px-4 py-2.5 text-sm font-bold text-slate-700 transition hover:bg-slate-200"
            >
              <span>→</span>
              روز قبل
            </Link>

            {selectedDate === today ? (
              <span className="inline-flex cursor-default items-center gap-2 rounded-xl bg-slate-200 px-4 py-2.5 text-sm font-bold text-slate-500">
                <span>●</span>
                امروز
              </span>
            ) : (
              <Link
                href={todayUrl}
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-indigo-700"
              >
                <span>●</span>
                امروز
              </Link>
            )}

            <Link
              href={nextDayUrl}
              className="inline-flex items-center gap-2 rounded-xl bg-slate-100 px-4 py-2.5 text-sm font-bold text-slate-700 transition hover:bg-slate-200"
            >
              روز بعد
              <span>←</span>
            </Link>
          </div>
        </div>
      </section>

      {/* ======================================
          عنوان تاریخ انتخاب‌شده
      ====================================== */}
      <section className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-bold text-sky-600">
            برنامه روز انتخاب‌شده
          </p>

          <h2 className="mt-1 text-2xl font-extrabold text-slate-900">
            {formatSelectedDate(selectedDate)}
          </h2>

          <p className="mt-2 text-sm text-slate-500">
            {selectedDoctor
              ? `نوبت‌های ${selectedDoctor.name} در این روز نمایش داده می‌شوند.`
              : "نوبت‌های همه پزشکان در این روز نمایش داده می‌شوند."}
          </p>
        </div>

        <Link
          href="/appointments"
          className="inline-flex w-fit items-center gap-2 text-sm font-bold text-sky-600 transition hover:text-sky-800"
        >
          مشاهده همه نوبت‌ها
          <span>←</span>
        </Link>
      </section>

      {/* ======================================
          کارت‌های آماری روزانه
      ====================================== */}
      <section className="mb-9 grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {/* کل نوبت‌ها */}
        <article className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-l from-slate-600 to-slate-400" />

          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-slate-500">
                کل نوبت‌ها
              </p>

              <p className="mt-3 text-4xl font-extrabold text-slate-800">
                {formatNumber(appointments.length)}
              </p>
            </div>

            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-100 text-xl">
              🗂️
            </div>
          </div>
        </article>

        {/* نوبت فعال */}
        <article className="relative overflow-hidden rounded-2xl border border-blue-100 bg-white p-5 shadow-sm">
          <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-l from-blue-600 to-cyan-400" />

          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-slate-500">
                نوبت فعال
              </p>

              <p className="mt-3 text-4xl font-extrabold text-blue-600">
                {formatNumber(activeAppointments.length)}
              </p>
            </div>

            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-blue-100 text-xl">
              ⏳
            </div>
          </div>
        </article>

        {/* انجام‌شده */}
        <article className="relative overflow-hidden rounded-2xl border border-emerald-100 bg-white p-5 shadow-sm">
          <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-l from-emerald-600 to-teal-400" />

          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-slate-500">
                انجام‌شده
              </p>

              <p className="mt-3 text-4xl font-extrabold text-emerald-600">
                {formatNumber(completedAppointments.length)}
              </p>
            </div>

            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-100 text-xl">
              ✓
            </div>
          </div>
        </article>

        {/* لغوشده */}
        <article className="relative overflow-hidden rounded-2xl border border-red-100 bg-white p-5 shadow-sm">
          <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-l from-red-600 to-rose-400" />

          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-slate-500">
                لغوشده
              </p>

              <p className="mt-3 text-4xl font-extrabold text-red-600">
                {formatNumber(canceledAppointments.length)}
              </p>
            </div>

            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-red-100 text-xl">
              ×
            </div>
          </div>
        </article>

        {/* عدم مراجعه */}
        <article className="relative overflow-hidden rounded-2xl border border-orange-100 bg-white p-5 shadow-sm">
          <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-l from-orange-600 to-amber-400" />

          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-slate-500">
                عدم مراجعه
              </p>

              <p className="mt-3 text-4xl font-extrabold text-orange-600">
                {formatNumber(noShowAppointments.length)}
              </p>
            </div>

            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-orange-100 text-xl">
              !
            </div>
          </div>
        </article>
      </section>

      {/* ======================================
          عنوان برنامه زمانی
      ====================================== */}
      <section className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-bold text-sky-600">
            برنامه زمان‌بندی روز
          </p>

          <h2 className="mt-1 text-2xl font-extrabold text-slate-900">
            نوبت‌های روز
          </h2>

          <p className="mt-2 text-sm text-slate-500">
            {formatNumber(appointments.length)} نوبت بر اساس ساعت مرتب شده است.
          </p>
        </div>

        <Link
          href="/appointments/new"
          className="inline-flex w-fit items-center gap-2 rounded-xl bg-sky-600 px-4 py-2.5 text-sm font-bold text-white shadow-lg shadow-sky-200 transition hover:-translate-y-0.5 hover:bg-sky-700"
        >
          <span className="text-lg leading-none">+</span>
          افزودن نوبت
        </Link>
      </section>

      {/* ======================================
          حالت خالی
      ====================================== */}
      {appointments.length === 0 ? (
        <section className="rounded-[26px] border border-dashed border-slate-300 bg-white p-10 text-center shadow-sm sm:p-14">
          <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-3xl bg-sky-50 text-4xl">
            🗓️
          </div>

          <h3 className="mt-6 text-2xl font-extrabold text-slate-900">
            برای این روز نوبتی ثبت نشده است
          </h3>

          <p className="mx-auto mt-3 max-w-lg text-sm leading-7 text-slate-500">
            می‌توانی یک روز دیگر را انتخاب کنی یا برای همین تاریخ،
            نوبت جدید ثبت کنی.
          </p>

          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <Link
              href={nextDayUrl}
              className="inline-flex items-center gap-2 rounded-xl bg-slate-100 px-5 py-3 text-sm font-bold text-slate-700 transition hover:bg-slate-200"
            >
              مشاهده روز بعد
              <span>←</span>
            </Link>

            <Link
              href="/appointments/new"
              className="inline-flex items-center gap-2 rounded-xl bg-sky-600 px-5 py-3 text-sm font-bold text-white shadow-lg shadow-sky-200 transition hover:-translate-y-0.5 hover:bg-sky-700"
            >
              <span className="text-lg">+</span>
              ثبت نوبت جدید
            </Link>
          </div>
        </section>
      ) : (
        /* ======================================
            لیست زمانی نوبت‌های روز
        ====================================== */
        <section className="grid gap-4">
          {appointments.map((appointment) => (
            <article
              key={appointment.id}
              className="group relative overflow-hidden rounded-[24px] border border-slate-200 bg-white p-5 shadow-sm transition duration-200 hover:-translate-y-0.5 hover:border-sky-200 hover:shadow-xl hover:shadow-slate-200"
            >
              {/* نوار رنگی بالا */}
              <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-l from-sky-600 via-cyan-500 to-indigo-400" />

              <div className="flex flex-col gap-5 lg:flex-row lg:items-center">
                {/* ساعت نوبت */}
                <div className="flex min-w-[135px] items-center justify-center rounded-2xl border border-sky-100 bg-sky-50 px-5 py-4 text-center">
                  <div>
                    <p className="text-xs font-bold text-sky-700">
                      ساعت نوبت
                    </p>

                    <p
                      className="mt-2 text-2xl font-extrabold text-sky-800"
                      dir="ltr"
                    >
                      {getTimeInTehran(
                        appointment.appointmentDate
                      )}
                    </p>
                  </div>
                </div>

                {/* پزشک و بیمار */}
                <div className="grid flex-1 gap-4 sm:grid-cols-2">
                  {/* پزشک */}
                  <div className="flex items-start gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-100 text-lg">
                      👨‍⚕️
                    </div>

                    <div>
                      <p className="text-xs text-slate-500">
                        پزشک
                      </p>

                      <Link
                        href={`/doctors/${appointment.doctor.id}`}
                        className="mt-1 block font-extrabold text-slate-900 transition hover:text-sky-700"
                      >
                        {appointment.doctor.name}
                      </Link>

                      <p className="mt-1 text-sm font-medium text-sky-700">
                        {appointment.doctor.specialty}
                      </p>
                    </div>
                  </div>

                  {/* بیمار */}
                  <div className="flex items-start gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-lg">
                      🧑
                    </div>

                    <div>
                      <p className="text-xs text-slate-500">
                        بیمار
                      </p>

                      <Link
                        href={`/patients/${appointment.patient.id}`}
                        className="mt-1 block font-extrabold text-slate-900 transition hover:text-sky-700"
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
                  </div>
                </div>

                {/* وضعیت و عملیات */}
                <div className="flex flex-col gap-3 lg:items-end">
                  <span
                    className={`w-fit rounded-full border px-3 py-1.5 text-xs font-bold ${getStatusClass(
                      appointment.status
                    )}`}
                  >
                    {appointment.status}
                  </span>

                  <div className="flex flex-wrap gap-2 lg:justify-end">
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
                      ویرایش نوبت
                    </Link>
                  </div>
                </div>
              </div>

              {/* توضیحات نوبت */}
              {appointment.notes && (
                <div className="mt-5 border-t border-slate-100 pt-4">
                  <p className="text-xs font-medium text-slate-500">
                    توضیحات نوبت
                  </p>

                  <p className="mt-2 text-sm leading-7 text-slate-700">
                    {appointment.notes}
                  </p>
                </div>
              )}
            </article>
          ))}
        </section>
      )}
    </main>
  );
}