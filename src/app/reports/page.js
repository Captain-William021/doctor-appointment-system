import Link from "next/link";
import { prisma } from "../../lib/prisma";
import {
  getNextDateInput,
  isValidDateInput,
  zonedDateTimeToUtc,
} from "../../lib/appointment-utils";

// ======================================
// وضعیت‌های مجاز نوبت در سامانه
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
// وضعیت‌هایی که نوبت فعال محسوب می‌شوند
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
// رنگ ظاهری هر وضعیت نوبت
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
// ساخت متن خلاصه بازه گزارش
// ======================================
function getReportRangeText(fromDate, toDate) {
  if (fromDate && toDate) {
    return `از ${fromDate} تا ${toDate}`;
  }

  if (fromDate) {
    return `از ${fromDate} تا امروز`;
  }

  if (toDate) {
    return `تا ${toDate}`;
  }

  return "همه تاریخ‌ها";
}

// ======================================
// صفحه گزارش‌ها
// ======================================
export default async function ReportsPage({ searchParams }) {
  // در نسخه‌های جدید Next.js، searchParams ممکن است Promise باشد.
  const params = await searchParams;

  // ======================================
  // دریافت فیلترها از آدرس صفحه
  // ======================================
  const selectedDoctorId = Number(params?.doctorId || "");

  const selectedStatus = String(
    params?.status || ""
  ).trim();

  const selectedFromDate = String(
    params?.from || ""
  ).trim();

  const selectedToDate = String(
    params?.to || ""
  ).trim();

  // ======================================
  // بررسی معتبر بودن فیلترها
  // ======================================
  const validDoctorId =
    Number.isInteger(selectedDoctorId) &&
    selectedDoctorId > 0;

  const validStatus =
    appointmentStatuses.includes(selectedStatus);

  const validFromDate =
    selectedFromDate &&
    isValidDateInput(selectedFromDate);

  const validToDate =
    selectedToDate &&
    isValidDateInput(selectedToDate);

  // بررسی اشتباه بودن ترتیب بازه تاریخ
  const invalidDateRange =
    validFromDate &&
    validToDate &&
    selectedFromDate > selectedToDate;

  // تعداد فیلترهای فعال
  const activeFiltersCount = [
    validDoctorId,
    validStatus,
    validFromDate,
    validToDate,
  ].filter(Boolean).length;

  // ======================================
  // ساخت شرط جست‌وجو برای Prisma
  // ======================================
  const where = {};

  // فیلتر پزشک
  if (validDoctorId) {
    where.doctorId = selectedDoctorId;
  }

  // فیلتر وضعیت
  if (validStatus) {
    where.status = selectedStatus;
  }

  // فیلتر بازه تاریخی
  //
  // فقط زمانی اعمال می‌شود که ترتیب تاریخ‌ها درست باشد.
  if (!invalidDateRange && (validFromDate || validToDate)) {
    const appointmentDateFilter = {};

    // از ابتدای تاریخ انتخاب‌شده
    if (validFromDate) {
      appointmentDateFilter.gte = zonedDateTimeToUtc(
        selectedFromDate,
        "00:00"
      );
    }

    // تا ابتدای روز بعد از تاریخ پایان
    //
    // به این شکل، خود روز پایان هم در گزارش حساب می‌شود.
    if (validToDate) {
      appointmentDateFilter.lt = zonedDateTimeToUtc(
        getNextDateInput(selectedToDate),
        "00:00"
      );
    }

    where.appointmentDate = appointmentDateFilter;
  }

  // ======================================
  // دریافت پزشکان برای فیلتر
  // و دریافت نوبت‌ها برای گزارش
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
      where,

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

      orderBy: {
        appointmentDate: "desc",
      },
    }),
  ]);

  // ======================================
  // پزشک انتخاب‌شده برای نمایش در هدر
  // ======================================
  const selectedDoctor = validDoctorId
    ? doctors.find(
        (doctor) => doctor.id === selectedDoctorId
      )
    : null;

  // ======================================
  // محاسبه آمار کلی نوبت‌ها
  // ======================================
  const totalAppointments = appointments.length;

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

  // ======================================
  // محاسبه گزارش جداگانه برای هر پزشک
  // ======================================
  const doctorReportsMap = new Map();

  appointments.forEach((appointment) => {
    const doctorId = appointment.doctor.id;

    // اگر پزشک هنوز به Map اضافه نشده باشد
    if (!doctorReportsMap.has(doctorId)) {
      doctorReportsMap.set(doctorId, {
        id: doctorId,
        name: appointment.doctor.name,
        specialty: appointment.doctor.specialty,
        total: 0,
        active: 0,
        completed: 0,
        canceled: 0,
        noShow: 0,
      });
    }

    const report = doctorReportsMap.get(doctorId);

    // افزایش تعداد کل نوبت‌های پزشک
    report.total += 1;

    // بررسی وضعیت نوبت
    if (activeStatuses.includes(appointment.status)) {
      report.active += 1;
    }

    if (appointment.status === "انجام شده") {
      report.completed += 1;
    }

    if (appointment.status === "لغو شده") {
      report.canceled += 1;
    }

    if (appointment.status === "عدم مراجعه") {
      report.noShow += 1;
    }
  });

  // تبدیل Map به آرایه و مرتب‌سازی بر اساس تعداد نوبت
  const doctorReports = Array.from(
    doctorReportsMap.values()
  ).sort((firstDoctor, secondDoctor) => {
    return secondDoctor.total - firstDoctor.total;
  });

  // ======================================
  // آخرین نوبت‌ها برای نمایش سریع
  // ======================================
  const recentAppointments = appointments.slice(0, 10);

  // خلاصه بازه انتخاب‌شده
  const reportRangeText = getReportRangeText(
    validFromDate ? selectedFromDate : "",
    validToDate ? selectedToDate : ""
  );

  return (
    <main
      className="min-h-screen bg-slate-100 p-4 sm:p-6 lg:p-8"
      dir="rtl"
    >
      {/* ======================================
          هدر اصلی صفحه گزارش‌ها
      ====================================== */}
      <header className="relative mb-7 overflow-hidden rounded-[28px] bg-gradient-to-l from-fuchsia-700 via-violet-600 to-indigo-500 p-6 text-white shadow-xl shadow-violet-200 sm:p-8 lg:p-10">
        {/* المان‌های تزئینی پس‌زمینه */}
        <div className="pointer-events-none absolute -top-24 -left-20 h-72 w-72 rounded-full bg-white/10 blur-2xl" />

        <div className="pointer-events-none absolute -bottom-32 right-1/3 h-80 w-80 rounded-full bg-fuchsia-200/20 blur-3xl" />

        <div className="pointer-events-none absolute left-14 top-10 hidden h-20 w-20 rotate-12 rounded-3xl border border-white/20 bg-white/10 lg:block" />

        <div className="relative flex flex-col gap-7 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <div className="flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-medium text-violet-50 backdrop-blur-sm">
                <span className="h-2 w-2 rounded-full bg-emerald-300" />
                تحلیل عملکرد مطب
              </span>

              {activeFiltersCount > 0 && (
                <span className="rounded-full bg-white/15 px-3 py-1.5 text-xs font-medium text-violet-50">
                  {formatNumber(activeFiltersCount)} فیلتر فعال
                </span>
              )}
            </div>

            <h1 className="mt-5 text-3xl font-extrabold tracking-tight sm:text-4xl lg:text-5xl">
              گزارش‌ها
            </h1>

            <p className="mt-4 max-w-xl text-sm leading-7 text-violet-50 sm:text-base">
              آمار نوبت‌ها، عملکرد پزشکان و آخرین مراجعه‌ها را
              بر اساس تاریخ، پزشک و وضعیت نوبت بررسی کن.
            </p>
          </div>

          <Link
            href="/appointments/new"
            className="inline-flex w-fit items-center justify-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-bold text-violet-700 shadow-lg shadow-violet-950/20 transition hover:-translate-y-0.5 hover:bg-violet-50"
          >
            <span className="text-lg leading-none">+</span>
            ثبت نوبت جدید
          </Link>
        </div>
      </header>

      {/* ======================================
          هشدار اشتباه بودن بازه تاریخ
      ====================================== */}
      {invalidDateRange && (
        <section className="mb-6 flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-red-100 text-lg">
            !
          </span>

          <div>
            <h2 className="font-extrabold">
              بازه تاریخ معتبر نیست
            </h2>

            <p className="mt-1 leading-7">
              تاریخ شروع نمی‌تواند بعد از تاریخ پایان باشد.
            </p>
          </div>
        </section>
      )}

      {/* ======================================
          فرم فیلتر گزارش
      ====================================== */}
      <section className="relative mb-9 overflow-hidden rounded-[24px] border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        {/* تزئین پس‌زمینه */}
        <div className="pointer-events-none absolute -left-16 -top-16 h-48 w-48 rounded-full bg-violet-50 blur-2xl" />

        <div className="relative">
          <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-violet-100 text-xl">
                ⚙️
              </div>

              <div>
                <p className="text-sm font-bold text-violet-600">
                  فیلتر گزارش
                </p>

                <h2 className="mt-1 text-xl font-extrabold text-slate-900">
                  محدوده گزارش را انتخاب کن
                </h2>

                <p className="mt-1 text-sm text-slate-500">
                  بازه زمانی، پزشک یا وضعیت نوبت را مشخص کن.
                </p>
              </div>
            </div>

            {activeFiltersCount > 0 && (
              <Link
                href="/reports"
                className="inline-flex w-fit items-center gap-2 rounded-lg bg-slate-100 px-3 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-200"
              >
                پاک‌کردن {formatNumber(activeFiltersCount)} فیلتر
                <span>×</span>
              </Link>
            )}
          </div>

          <form method="GET">
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
              {/* تاریخ شروع */}
              <div>
                <label
                  htmlFor="from"
                  className="mb-2 block text-sm font-bold text-slate-700"
                >
                  از تاریخ
                </label>

                <input
                  id="from"
                  name="from"
                  type="date"
                  defaultValue={
                    validFromDate ? selectedFromDate : ""
                  }
                  className="w-full rounded-xl border border-slate-300 bg-white p-3 text-sm text-slate-800 outline-none transition focus:border-violet-500 focus:ring-2 focus:ring-violet-100"
                />
              </div>

              {/* تاریخ پایان */}
              <div>
                <label
                  htmlFor="to"
                  className="mb-2 block text-sm font-bold text-slate-700"
                >
                  تا تاریخ
                </label>

                <input
                  id="to"
                  name="to"
                  type="date"
                  defaultValue={
                    validToDate ? selectedToDate : ""
                  }
                  className="w-full rounded-xl border border-slate-300 bg-white p-3 text-sm text-slate-800 outline-none transition focus:border-violet-500 focus:ring-2 focus:ring-violet-100"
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
                  className="w-full rounded-xl border border-slate-300 bg-white p-3 text-sm text-slate-800 outline-none transition focus:border-violet-500 focus:ring-2 focus:ring-violet-100"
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

              {/* انتخاب وضعیت */}
              <div>
                <label
                  htmlFor="status"
                  className="mb-2 block text-sm font-bold text-slate-700"
                >
                  وضعیت نوبت
                </label>

                <select
                  id="status"
                  name="status"
                  defaultValue={
                    validStatus ? selectedStatus : ""
                  }
                  className="w-full rounded-xl border border-slate-300 bg-white p-3 text-sm text-slate-800 outline-none transition focus:border-violet-500 focus:ring-2 focus:ring-violet-100"
                >
                  <option value="">همه وضعیت‌ها</option>

                  {appointmentStatuses.map((status) => (
                    <option key={status} value={status}>
                      {status}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* دکمه‌های فیلتر */}
            <div className="mt-6 flex flex-wrap gap-3">
              <button
                type="submit"
                className="inline-flex items-center gap-2 rounded-xl bg-violet-600 px-5 py-3 text-sm font-bold text-white shadow-lg shadow-violet-200 transition hover:-translate-y-0.5 hover:bg-violet-700"
              >
                <span>🔎</span>
                نمایش گزارش
              </button>

              <Link
                href="/reports"
                className="inline-flex items-center gap-2 rounded-xl bg-slate-100 px-5 py-3 text-sm font-bold text-slate-700 transition hover:bg-slate-200"
              >
                <span>↻</span>
                پاک‌کردن فیلترها
              </Link>
            </div>
          </form>
        </div>
      </section>

      {/* ======================================
          اطلاعات گزارش فعلی
      ====================================== */}
      <section className="mb-6 flex flex-col gap-3 rounded-2xl border border-violet-100 bg-violet-50 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-bold text-violet-700">
            گزارش فعلی
          </p>

          <p className="mt-1 text-sm font-bold text-slate-800">
            بازه: {reportRangeText}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {selectedDoctor && (
            <span className="rounded-full bg-white px-3 py-1.5 text-xs font-bold text-violet-700">
              پزشک: {selectedDoctor.name}
            </span>
          )}

          {validStatus && (
            <span
              className={`rounded-full border px-3 py-1.5 text-xs font-bold ${getStatusClass(
                selectedStatus
              )}`}
            >
              وضعیت: {selectedStatus}
            </span>
          )}

          {!selectedDoctor && !validStatus && (
            <span className="rounded-full bg-white px-3 py-1.5 text-xs font-bold text-slate-600">
              همه پزشکان و همه وضعیت‌ها
            </span>
          )}
        </div>
      </section>

      {/* ======================================
          کارت‌های آماری
      ====================================== */}
      <section className="mb-10 grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {/* کل نوبت‌ها */}
        <article className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-l from-slate-600 to-slate-400" />

          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-slate-500">
                کل نوبت‌ها
              </p>

              <p className="mt-3 text-4xl font-extrabold text-slate-800">
                {formatNumber(totalAppointments)}
              </p>
            </div>

            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-100 text-xl">
              🗂️
            </div>
          </div>

          <p className="mt-4 text-xs text-slate-500">
            تعداد نوبت‌های مطابق با فیلتر فعلی.
          </p>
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

          <p className="mt-4 text-xs text-slate-500">
            نوبت‌های ثبت‌شده، رزرو‌شده و تأییدشده.
          </p>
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

          <p className="mt-4 text-xs text-slate-500">
            نوبت‌هایی که با موفقیت انجام شده‌اند.
          </p>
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

          <p className="mt-4 text-xs text-slate-500">
            نوبت‌هایی که توسط مطب یا بیمار لغو شده‌اند.
          </p>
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

          <p className="mt-4 text-xs text-slate-500">
            بیمارانی که در زمان نوبت مراجعه نکرده‌اند.
          </p>
        </article>
      </section>

      {/* ======================================
          عنوان گزارش عملکرد پزشکان
      ====================================== */}
      <section className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-bold text-violet-600">
            عملکرد کادر درمان
          </p>

          <h2 className="mt-1 text-2xl font-extrabold text-slate-900">
            گزارش پزشکان
          </h2>

          <p className="mt-2 text-sm text-slate-500">
            تعداد نوبت‌ها و وضعیت مراجعه‌ها برای هر پزشک
          </p>
        </div>

        <span className="w-fit rounded-full bg-violet-100 px-3 py-1.5 text-xs font-bold text-violet-700">
          {formatNumber(doctorReports.length)} پزشک در گزارش
        </span>
      </section>

      {/* ======================================
          گزارش پزشکان
      ====================================== */}
      {doctorReports.length === 0 ? (
        <section className="mb-10 rounded-[26px] border border-dashed border-slate-300 bg-white p-10 text-center shadow-sm sm:p-14">
          <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-3xl bg-violet-50 text-4xl">
            📊
          </div>

          <h3 className="mt-6 text-2xl font-extrabold text-slate-900">
            گزارشی برای نمایش وجود ندارد
          </h3>

          <p className="mx-auto mt-3 max-w-lg text-sm leading-7 text-slate-500">
            فیلترها را تغییر بده یا ابتدا نوبت جدید ثبت کن تا عملکرد پزشکان در این بخش نمایش داده شود.
          </p>

          <div className="mt-7 flex flex-wrap justify-center gap-3">
            {activeFiltersCount > 0 && (
              <Link
                href="/reports"
                className="inline-flex items-center gap-2 rounded-xl bg-slate-100 px-5 py-3 text-sm font-bold text-slate-700 transition hover:bg-slate-200"
              >
                پاک‌کردن فیلترها
                <span>↻</span>
              </Link>
            )}

            <Link
              href="/appointments/new"
              className="inline-flex items-center gap-2 rounded-xl bg-violet-600 px-5 py-3 text-sm font-bold text-white shadow-lg shadow-violet-200 transition hover:-translate-y-0.5 hover:bg-violet-700"
            >
              <span className="text-lg">+</span>
              ثبت نوبت جدید
            </Link>
          </div>
        </section>
      ) : (
        <>
          {/* ======================================
              کارت‌های گزارش پزشکان در موبایل
          ====================================== */}
          <section className="mb-10 grid gap-4 md:hidden">
            {doctorReports.map((doctor) => (
              <article
                key={doctor.id}
                className="relative overflow-hidden rounded-[24px] border border-slate-200 bg-white p-5 shadow-sm"
              >
                <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-l from-violet-600 via-fuchsia-500 to-indigo-400" />

                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-blue-100 text-xl">
                      👨‍⚕️
                    </div>

                    <div>
                      <Link
                        href={`/doctors/${doctor.id}`}
                        className="font-extrabold text-slate-900 transition hover:text-violet-700"
                      >
                        {doctor.name}
                      </Link>

                      <p className="mt-1 text-sm font-medium text-violet-700">
                        {doctor.specialty}
                      </p>
                    </div>
                  </div>

                  <span className="rounded-full border border-violet-100 bg-violet-50 px-3 py-1.5 text-xs font-bold text-violet-700">
                    {formatNumber(doctor.total)} نوبت
                  </span>
                </div>

                <div className="mt-5 grid grid-cols-2 gap-3">
                  <div className="rounded-xl bg-blue-50 p-3">
                    <p className="text-xs font-medium text-blue-700">
                      فعال
                    </p>

                    <p className="mt-2 text-xl font-extrabold text-blue-800">
                      {formatNumber(doctor.active)}
                    </p>
                  </div>

                  <div className="rounded-xl bg-emerald-50 p-3">
                    <p className="text-xs font-medium text-emerald-700">
                      انجام‌شده
                    </p>

                    <p className="mt-2 text-xl font-extrabold text-emerald-800">
                      {formatNumber(doctor.completed)}
                    </p>
                  </div>

                  <div className="rounded-xl bg-red-50 p-3">
                    <p className="text-xs font-medium text-red-700">
                      لغوشده
                    </p>

                    <p className="mt-2 text-xl font-extrabold text-red-800">
                      {formatNumber(doctor.canceled)}
                    </p>
                  </div>

                  <div className="rounded-xl bg-orange-50 p-3">
                    <p className="text-xs font-medium text-orange-700">
                      عدم مراجعه
                    </p>

                    <p className="mt-2 text-xl font-extrabold text-orange-800">
                      {formatNumber(doctor.noShow)}
                    </p>
                  </div>
                </div>

                <Link
                  href={`/doctors/${doctor.id}`}
                  className="mt-5 inline-flex items-center gap-2 rounded-lg bg-violet-50 px-4 py-2 text-sm font-bold text-violet-700 transition hover:bg-violet-100"
                >
                  <span>📁</span>
                  پرونده پزشک
                </Link>
              </article>
            ))}
          </section>

          {/* ======================================
              جدول گزارش پزشکان در دسکتاپ
          ====================================== */}
          <section className="mb-10 hidden overflow-hidden rounded-[24px] border border-slate-200 bg-white shadow-sm md:block">
            <div className="flex items-center justify-between border-b border-slate-100 bg-gradient-to-l from-slate-50 to-white px-6 py-4">
              <p className="text-sm font-bold text-slate-700">
                گزارش عملکرد پزشکان
              </p>

              <span className="rounded-full bg-violet-50 px-3 py-1.5 text-xs font-bold text-violet-700">
                {formatNumber(doctorReports.length)} مورد
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="min-w-[950px] w-full text-right">
                <thead className="bg-slate-50 text-sm text-slate-500">
                  <tr>
                    <th className="px-6 py-4 font-bold">
                      پزشک
                    </th>

                    <th className="px-6 py-4 font-bold">
                      کل نوبت‌ها
                    </th>

                    <th className="px-6 py-4 font-bold">
                      فعال
                    </th>

                    <th className="px-6 py-4 font-bold">
                      انجام‌شده
                    </th>

                    <th className="px-6 py-4 font-bold">
                      لغوشده
                    </th>

                    <th className="px-6 py-4 font-bold">
                      عدم مراجعه
                    </th>

                    <th className="px-6 py-4 font-bold">
                      پرونده
                    </th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-100">
                  {doctorReports.map((doctor) => (
                    <tr
                      key={doctor.id}
                      className="transition hover:bg-violet-50/40"
                    >
                      {/* پزشک */}
                      <td className="px-6 py-5">
                        <div className="flex items-center gap-3">
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-100 text-lg">
                            👨‍⚕️
                          </div>

                          <div>
                            <Link
                              href={`/doctors/${doctor.id}`}
                              className="font-bold text-slate-900 transition hover:text-violet-700"
                            >
                              {doctor.name}
                            </Link>

                            <p className="mt-1 text-xs font-medium text-violet-700">
                              {doctor.specialty}
                            </p>
                          </div>
                        </div>
                      </td>

                      {/* کل نوبت‌ها */}
                      <td className="px-6 py-5">
                        <span className="rounded-full bg-slate-100 px-3 py-1.5 text-sm font-bold text-slate-700">
                          {formatNumber(doctor.total)}
                        </span>
                      </td>

                      {/* فعال */}
                      <td className="px-6 py-5 font-bold text-blue-700">
                        {formatNumber(doctor.active)}
                      </td>

                      {/* انجام‌شده */}
                      <td className="px-6 py-5 font-bold text-emerald-700">
                        {formatNumber(doctor.completed)}
                      </td>

                      {/* لغوشده */}
                      <td className="px-6 py-5 font-bold text-red-700">
                        {formatNumber(doctor.canceled)}
                      </td>

                      {/* عدم مراجعه */}
                      <td className="px-6 py-5 font-bold text-orange-700">
                        {formatNumber(doctor.noShow)}
                      </td>

                      {/* پرونده */}
                      <td className="px-6 py-5">
                        <Link
                          href={`/doctors/${doctor.id}`}
                          className="inline-flex items-center gap-2 rounded-lg bg-violet-50 px-3 py-2 text-sm font-bold text-violet-700 transition hover:bg-violet-100"
                        >
                          <span>📁</span>
                          مشاهده پرونده
                        </Link>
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
          عنوان آخرین نوبت‌های گزارش
      ====================================== */}
      <section className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-bold text-violet-600">
            مرور سریع نوبت‌ها
          </p>

          <h2 className="mt-1 text-2xl font-extrabold text-slate-900">
            آخرین نوبت‌ها
          </h2>

          <p className="mt-2 text-sm text-slate-500">
            حداکثر ۱۰ نوبت آخر مطابق با فیلترهای فعلی
          </p>
        </div>

        <Link
          href="/appointments"
          className="inline-flex w-fit items-center gap-2 text-sm font-bold text-violet-600 transition hover:text-violet-800"
        >
          مشاهده همه نوبت‌ها
          <span>←</span>
        </Link>
      </section>

      {/* ======================================
          آخرین نوبت‌ها
      ====================================== */}
      {recentAppointments.length === 0 ? (
        <section className="rounded-[26px] border border-dashed border-slate-300 bg-white p-10 text-center shadow-sm">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-slate-50 text-3xl">
            📅
          </div>

          <p className="mt-5 text-sm font-bold text-slate-600">
            نوبتی برای نمایش وجود ندارد.
          </p>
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
                <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-l from-violet-600 via-fuchsia-500 to-indigo-400" />

                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-xs text-slate-500">
                      پزشک
                    </p>

                    <Link
                      href={`/doctors/${appointment.doctor.id}`}
                      className="mt-1 block font-extrabold text-slate-900 transition hover:text-violet-700"
                    >
                      {appointment.doctor.name}
                    </Link>

                    <p className="mt-1 text-sm text-violet-700">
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

                <div className="mt-5 grid gap-4 rounded-2xl bg-slate-50 p-4">
                  <div>
                    <p className="text-xs text-slate-500">
                      بیمار
                    </p>

                    <Link
                      href={`/patients/${appointment.patient.id}`}
                      className="mt-1 block text-sm font-bold text-slate-800 transition hover:text-violet-700"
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

                  <div className="border-t border-slate-200 pt-4">
                    <p className="text-xs text-slate-500">
                      تاریخ و ساعت
                    </p>

                    <p className="mt-1 text-sm font-bold text-slate-700">
                      {formatAppointmentDate(
                        appointment.appointmentDate
                      )}
                    </p>
                  </div>
                </div>

                <Link
                  href={`/appointments/${appointment.id}/edit`}
                  className="mt-5 inline-flex items-center gap-2 rounded-lg bg-amber-50 px-4 py-2 text-sm font-bold text-amber-700 transition hover:bg-amber-100"
                >
                  <span>✎</span>
                  ویرایش نوبت
                </Link>
              </article>
            ))}
          </section>

          {/* ======================================
              جدول نوبت‌ها در دسکتاپ
          ====================================== */}
          <section className="hidden overflow-hidden rounded-[24px] border border-slate-200 bg-white shadow-sm md:block">
            <div className="flex items-center justify-between border-b border-slate-100 bg-gradient-to-l from-slate-50 to-white px-6 py-4">
              <p className="text-sm font-bold text-slate-700">
                آخرین نوبت‌های گزارش
              </p>

              <span className="rounded-full bg-violet-50 px-3 py-1.5 text-xs font-bold text-violet-700">
                {formatNumber(recentAppointments.length)} مورد
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="min-w-[950px] w-full text-right">
                <thead className="bg-slate-50 text-sm text-slate-500">
                  <tr>
                    <th className="px-6 py-4 font-bold">
                      پزشک
                    </th>

                    <th className="px-6 py-4 font-bold">
                      بیمار
                    </th>

                    <th className="px-6 py-4 font-bold">
                      تاریخ و ساعت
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
                      className="transition hover:bg-violet-50/40"
                    >
                      {/* پزشک */}
                      <td className="px-6 py-5">
                        <div className="flex items-center gap-3">
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-100 text-lg">
                            👨‍⚕️
                          </div>

                          <div>
                            <Link
                              href={`/doctors/${appointment.doctor.id}`}
                              className="font-bold text-slate-900 transition hover:text-violet-700"
                            >
                              {appointment.doctor.name}
                            </Link>

                            <p className="mt-1 text-xs font-medium text-violet-700">
                              {appointment.doctor.specialty}
                            </p>
                          </div>
                        </div>
                      </td>

                      {/* بیمار */}
                      <td className="px-6 py-5">
                        <Link
                          href={`/patients/${appointment.patient.id}`}
                          className="font-bold text-slate-800 transition hover:text-violet-700"
                        >
                          {appointment.patient.name}
                        </Link>

                        <p
                          className="mt-1 text-xs text-slate-500"
                          dir="ltr"
                        >
                          {appointment.patient.phone}
                        </p>
                      </td>

                      {/* تاریخ و ساعت */}
                      <td className="whitespace-nowrap px-6 py-5 text-sm font-medium text-slate-700">
                        {formatAppointmentDate(
                          appointment.appointmentDate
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
                        <Link
                          href={`/appointments/${appointment.id}/edit`}
                          className="inline-flex items-center gap-2 rounded-lg bg-amber-50 px-3 py-2 text-sm font-bold text-amber-700 transition hover:bg-amber-100"
                        >
                          <span>✎</span>
                          ویرایش
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </main>
  );
}