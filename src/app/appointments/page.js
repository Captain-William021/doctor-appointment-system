import Link from "next/link";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "../../lib/prisma";
import DeleteAppointmentButton from "../../components/DeleteAppointmentButton";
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
// تبدیل عدد به رقم فارسی
// ======================================
function formatNumber(number) {
  return new Intl.NumberFormat("fa-IR").format(number);
}

// ======================================
// فرمت نمایش تاریخ و ساعت نوبت به فارسی
// ======================================
function formatAppointmentDate(date) {
  return new Intl.DateTimeFormat("fa-IR", {
    timeZone: "Asia/Tehran",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(date));
}

// ======================================
// فرمت نمایش فقط ساعت نوبت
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
// کلاس ظاهری هر وضعیت نوبت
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
// بررسی نوبت‌های فعال
//
// نوبت‌های لغوشده، انجام‌شده و عدم مراجعه
// در آمار نوبت‌های فعال حساب نمی‌شوند.
// ======================================
function isActiveAppointment(status) {
  return [
    "ثبت شده",
    "رزرو شده",
    "تأیید شده",
  ].includes(status);
}

// ======================================
// ساخت آدرس صفحه نوبت‌ها
//
// برای حفظ فیلترها بعد از تغییر وضعیت یا حذف نوبت
// استفاده می‌شود.
// ======================================
function buildAppointmentsUrl(message, filters = {}) {
  const params = new URLSearchParams();

  if (filters.doctorId) {
    params.set("doctorId", String(filters.doctorId));
  }

  if (filters.patientId) {
    params.set("patientId", String(filters.patientId));
  }

  if (filters.status) {
    params.set("status", filters.status);
  }

  if (filters.date) {
    params.set("date", filters.date);
  }

  if (message) {
    params.set("message", message);
  }

  const queryString = params.toString();

  return queryString
    ? `/appointments?${queryString}`
    : "/appointments";
}

// ======================================
// صفحه مدیریت نوبت‌ها
// ======================================
export default async function AppointmentsPage({
  searchParams,
}) {
  // در Next.js جدید، searchParams ممکن است Promise باشد.
  const params = await searchParams;

  // ======================================
  // دریافت فیلترهای صفحه از آدرس
  // ======================================
  const selectedDoctorId = Number(params?.doctorId);
  const selectedPatientId = Number(params?.patientId);

  const selectedStatus = String(
    params?.status || ""
  ).trim();

  const selectedDate = String(
    params?.date || ""
  ).trim();

  const message = String(
    params?.message || ""
  ).trim();

  // ======================================
  // بررسی معتبر بودن مقادیر فیلتر
  // ======================================
  const validDoctorId =
    Number.isInteger(selectedDoctorId) &&
    selectedDoctorId > 0;

  const validPatientId =
    Number.isInteger(selectedPatientId) &&
    selectedPatientId > 0;

  const validStatus =
    appointmentStatuses.includes(selectedStatus);

  const validDate =
    selectedDate && isValidDateInput(selectedDate);

  // ======================================
  // نگهداری فیلترهای معتبر فعلی
  //
  // این اطلاعات بعد از تغییر وضعیت یا حذف نوبت
  // در آدرس صفحه حفظ می‌شوند.
  // ======================================
  const currentFilters = {
    doctorId: validDoctorId ? selectedDoctorId : null,
    patientId: validPatientId ? selectedPatientId : null,
    status: validStatus ? selectedStatus : "",
    date: validDate ? selectedDate : "",
  };

  // تعداد فیلترهای فعال
  const activeFiltersCount = [
    validDoctorId,
    validPatientId,
    validStatus,
    validDate,
  ].filter(Boolean).length;

  // ======================================
  // ساخت شرط جست‌وجو برای Prisma
  // ======================================
  const where = {};

  // فیلتر پزشک
  if (validDoctorId) {
    where.doctorId = selectedDoctorId;
  }

  // فیلتر بیمار
  if (validPatientId) {
    where.patientId = selectedPatientId;
  }

  // فیلتر وضعیت
  if (validStatus) {
    where.status = selectedStatus;
  }

  // فیلتر روز مشخص
  if (validDate) {
    // ابتدای روز انتخاب‌شده
    const startOfDay = zonedDateTimeToUtc(
      selectedDate,
      "00:00"
    );

    // ابتدای روز بعد
    const endOfDay = zonedDateTimeToUtc(
      getNextDateInput(selectedDate),
      "00:00"
    );

    where.appointmentDate = {
      gte: startOfDay,
      lt: endOfDay,
    };
  }

  // ======================================
  // دریافت نوبت‌ها، پزشکان و بیماران
  // ======================================
  const [appointments, doctors, patients] = await Promise.all([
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
        appointmentDate: "asc",
      },
    }),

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

    prisma.patient.findMany({
      select: {
        id: true,
        name: true,
        phone: true,
      },

      orderBy: {
        name: "asc",
      },
    }),
  ]);

  // ======================================
  // محاسبه آمار نوبت‌های فیلترشده
  // ======================================
  const activeAppointments = appointments.filter(
    (appointment) =>
      isActiveAppointment(appointment.status)
  );

  const completedAppointments = appointments.filter(
    (appointment) =>
      appointment.status === "انجام شده"
  );

  const canceledAppointments = appointments.filter(
    (appointment) =>
      appointment.status === "لغو شده"
  );

  // ======================================
  // تغییر وضعیت نوبت
  // ======================================
  async function updateAppointmentStatus(formData) {
    "use server";

    // دریافت اطلاعات از فرم
    const appointmentId = Number(
      formData.get("appointmentId")
    );

    const status = String(
      formData.get("status") || ""
    ).trim();

    // بررسی معتبر بودن شناسه
    if (
      !Number.isInteger(appointmentId) ||
      appointmentId <= 0
    ) {
      redirect(
        buildAppointmentsUrl(
          "invalid-id",
          currentFilters
        )
      );
    }

    // بررسی معتبر بودن وضعیت
    if (!appointmentStatuses.includes(status)) {
      redirect(
        buildAppointmentsUrl(
          "invalid-status",
          currentFilters
        )
      );
    }

    // بررسی وجود نوبت
    const appointment =
      await prisma.appointment.findUnique({
        where: {
          id: appointmentId,
        },

        select: {
          id: true,
          doctorId: true,
          patientId: true,
        },
      });

    // اگر نوبت پیدا نشد
    if (!appointment) {
      redirect(
        buildAppointmentsUrl(
          "not-found",
          currentFilters
        )
      );
    }

    // به‌روزرسانی وضعیت نوبت
    await prisma.appointment.update({
      where: {
        id: appointmentId,
      },

      data: {
        status,
      },
    });

    // تازه‌سازی صفحه‌های وابسته
    revalidatePath("/");
    revalidatePath("/appointments");
    revalidatePath("/appointments/new");
    revalidatePath("/calendar");
    revalidatePath("/reports");
    revalidatePath(`/doctors/${appointment.doctorId}`);
    revalidatePath(`/patients/${appointment.patientId}`);

    // نمایش پیام موفقیت همراه با حفظ فیلترها
    redirect(
      buildAppointmentsUrl(
        "status-updated",
        currentFilters
      )
    );
  }

  // ======================================
  // حذف کامل نوبت
  // ======================================
  async function deleteAppointment(formData) {
    "use server";

    // دریافت شناسه نوبت
    const appointmentId = Number(
      formData.get("appointmentId")
    );

    // بررسی معتبر بودن شناسه
    if (
      !Number.isInteger(appointmentId) ||
      appointmentId <= 0
    ) {
      redirect(
        buildAppointmentsUrl(
          "invalid-id",
          currentFilters
        )
      );
    }

    // دریافت نوبت برای بررسی وجود آن
    // و تازه‌سازی پرونده پزشک و بیمار مرتبط
    const appointment =
      await prisma.appointment.findUnique({
        where: {
          id: appointmentId,
        },

        select: {
          id: true,
          doctorId: true,
          patientId: true,
        },
      });

    // اگر نوبت وجود نداشت
    if (!appointment) {
      redirect(
        buildAppointmentsUrl(
          "not-found",
          currentFilters
        )
      );
    }

    // حذف نوبت از دیتابیس
    await prisma.appointment.delete({
      where: {
        id: appointmentId,
      },
    });

    // تازه‌سازی مسیرهای وابسته
    revalidatePath("/");
    revalidatePath("/appointments");
    revalidatePath("/appointments/new");
    revalidatePath("/calendar");
    revalidatePath("/reports");
    revalidatePath(`/doctors/${appointment.doctorId}`);
    revalidatePath(`/patients/${appointment.patientId}`);

    // بازگشت همراه پیام موفقیت و حفظ فیلترها
    redirect(
      buildAppointmentsUrl(
        "deleted",
        currentFilters
      )
    );
  }

  return (
    <main
      className="min-h-screen bg-slate-100 p-4 sm:p-6 lg:p-8"
      dir="rtl"
    >
      {/* ======================================
          هدر اصلی صفحه نوبت‌ها
      ====================================== */}
      <header className="relative mb-7 overflow-hidden rounded-[28px] bg-gradient-to-l from-violet-700 via-indigo-600 to-blue-500 p-6 text-white shadow-xl shadow-indigo-200 sm:p-8">
        {/* المان‌های تزئینی پس‌زمینه */}
        <div className="pointer-events-none absolute -top-24 -left-20 h-64 w-64 rounded-full bg-white/10 blur-2xl" />

        <div className="pointer-events-none absolute -bottom-28 right-1/3 h-64 w-64 rounded-full bg-cyan-200/20 blur-3xl" />

        <div className="pointer-events-none absolute left-14 top-10 hidden h-20 w-20 rotate-12 rounded-3xl border border-white/20 bg-white/10 lg:block" />

        <div className="relative flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          {/* عنوان و توضیحات */}
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-medium text-indigo-50 backdrop-blur-sm">
                <span className="h-2 w-2 rounded-full bg-emerald-300" />
                مدیریت نوبت‌های مطب
              </span>

              {activeFiltersCount > 0 && (
                <span className="rounded-full bg-white/15 px-3 py-1.5 text-xs font-medium text-indigo-50">
                  {formatNumber(activeFiltersCount)} فیلتر فعال
                </span>
              )}
            </div>

            <h1 className="mt-5 text-3xl font-extrabold tracking-tight sm:text-4xl">
              نوبت‌ها
            </h1>

            <p className="mt-3 max-w-2xl text-sm leading-7 text-indigo-50 sm:text-base">
              مشاهده، فیلتر، تغییر وضعیت، ویرایش و مدیریت نوبت‌های
              ثبت‌شده پزشکان و بیماران.
            </p>
          </div>

          {/* دکمه ثبت نوبت جدید */}
          <Link
            href="/appointments/new"
            className="inline-flex w-fit items-center justify-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-bold text-indigo-700 shadow-lg shadow-indigo-950/20 transition hover:-translate-y-0.5 hover:bg-indigo-50"
          >
            <span className="text-lg leading-none">+</span>
            ثبت نوبت جدید
          </Link>
        </div>
      </header>

      {/* ======================================
          پیام‌های سیستم
      ====================================== */}
      {message === "status-updated" && (
        <div className="mb-6 flex items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-lg">
            ✓
          </span>

          <p className="font-medium">
            وضعیت نوبت با موفقیت تغییر کرد.
          </p>
        </div>
      )}

      {message === "deleted" && (
        <div className="mb-6 flex items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-lg">
            ✓
          </span>

          <p className="font-medium">
            نوبت با موفقیت حذف شد.
          </p>
        </div>
      )}

      {message === "not-found" && (
        <div className="mb-6 flex items-center gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-red-100 text-lg">
            !
          </span>

          <p className="font-medium">
            نوبت موردنظر پیدا نشد.
          </p>
        </div>
      )}

      {message === "invalid-id" && (
        <div className="mb-6 flex items-center gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-red-100 text-lg">
            !
          </span>

          <p className="font-medium">
            شناسه نوبت معتبر نیست.
          </p>
        </div>
      )}

      {message === "invalid-status" && (
        <div className="mb-6 flex items-center gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-red-100 text-lg">
            !
          </span>

          <p className="font-medium">
            وضعیت انتخاب‌شده معتبر نیست.
          </p>
        </div>
      )}

      {/* ======================================
          کارت‌های آماری نوبت‌ها
      ====================================== */}
      <section className="mb-9 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {/* همه نوبت‌ها */}
        <article className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-l from-slate-600 to-slate-400" />

          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-slate-500">
                همه نوبت‌ها
              </p>

              <p className="mt-3 text-4xl font-extrabold text-slate-800">
                {formatNumber(appointments.length)}
              </p>
            </div>

            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-2xl">
              🗂️
            </div>
          </div>

          <p className="mt-4 text-xs text-slate-500">
            نوبت‌های نمایش‌داده‌شده با فیلتر فعلی.
          </p>
        </article>

        {/* نوبت‌های فعال */}
        <article className="relative overflow-hidden rounded-2xl border border-blue-100 bg-white p-5 shadow-sm">
          <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-l from-blue-600 to-cyan-400" />

          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-slate-500">
                نوبت‌های فعال
              </p>

              <p className="mt-3 text-4xl font-extrabold text-blue-600">
                {formatNumber(activeAppointments.length)}
              </p>
            </div>

            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-100 text-2xl">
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

            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-100 text-2xl">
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

            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-red-100 text-2xl">
              ×
            </div>
          </div>

          <p className="mt-4 text-xs text-slate-500">
            نوبت‌هایی که وضعیت آن‌ها لغو شده است.
          </p>
        </article>
      </section>

      {/* ======================================
          فرم فیلتر نوبت‌ها
      ====================================== */}
      <form
        className="relative mb-9 overflow-hidden rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
        method="GET"
      >
        {/* تزئین پس‌زمینه */}
        <div className="pointer-events-none absolute -left-14 -top-14 h-44 w-44 rounded-full bg-indigo-50 blur-2xl" />

        <div className="relative">
          <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-indigo-100 text-xl">
                ⚙️
              </div>

              <div>
                <h2 className="text-lg font-extrabold text-slate-900">
                  فیلتر نوبت‌ها
                </h2>

                <p className="mt-1 text-sm text-slate-500">
                  بر اساس پزشک، بیمار، تاریخ یا وضعیت جست‌وجو کن.
                </p>
              </div>
            </div>

            {activeFiltersCount > 0 && (
              <Link
                href="/appointments"
                className="inline-flex w-fit items-center gap-2 rounded-lg bg-slate-100 px-3 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-200"
              >
                پاک‌کردن {formatNumber(activeFiltersCount)} فیلتر
                <span>×</span>
              </Link>
            )}
          </div>

          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            {/* فیلتر پزشک */}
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
                className="w-full rounded-xl border border-slate-300 bg-white p-3 text-sm text-slate-800 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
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

            {/* فیلتر بیمار */}
            <div>
              <label
                htmlFor="patientId"
                className="mb-2 block text-sm font-bold text-slate-700"
              >
                بیمار
              </label>

              <select
                id="patientId"
                name="patientId"
                defaultValue={
                  validPatientId
                    ? String(selectedPatientId)
                    : ""
                }
                className="w-full rounded-xl border border-slate-300 bg-white p-3 text-sm text-slate-800 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
              >
                <option value="">همه بیماران</option>

                {patients.map((patient) => (
                  <option
                    key={patient.id}
                    value={patient.id}
                  >
                    {patient.name} - {patient.phone}
                  </option>
                ))}
              </select>
            </div>

            {/* فیلتر تاریخ */}
            <div>
              <label
                htmlFor="date"
                className="mb-2 block text-sm font-bold text-slate-700"
              >
                تاریخ
              </label>

              <input
                id="date"
                name="date"
                type="date"
                defaultValue={
                  validDate ? selectedDate : ""
                }
                className="w-full rounded-xl border border-slate-300 bg-white p-3 text-sm text-slate-800 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
              />
            </div>

            {/* فیلتر وضعیت */}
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
                className="w-full rounded-xl border border-slate-300 bg-white p-3 text-sm text-slate-800 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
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

          {/* دکمه‌های فرم فیلتر */}
          <div className="mt-6 flex flex-wrap gap-3">
            <button
              type="submit"
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-bold text-white shadow-lg shadow-indigo-200 transition hover:-translate-y-0.5 hover:bg-indigo-700"
            >
              <span>🔎</span>
              اعمال فیلتر
            </button>

            <Link
              href="/appointments"
              className="inline-flex items-center gap-2 rounded-xl bg-slate-100 px-5 py-3 text-sm font-bold text-slate-700 transition hover:bg-slate-200"
            >
              <span>↻</span>
              پاک‌کردن فیلترها
            </Link>
          </div>
        </div>
      </form>

      {/* ======================================
          عنوان بخش فهرست نوبت‌ها
      ====================================== */}
      <section className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-bold text-indigo-600">
            فهرست نوبت‌های ثبت‌شده
          </p>

          <h2 className="mt-1 text-2xl font-extrabold text-slate-900">
            نوبت‌های قابل مدیریت
          </h2>

          <p className="mt-2 text-sm text-slate-500">
            {formatNumber(appointments.length)} نوبت مطابق با
            فیلترهای فعلی نمایش داده می‌شود.
          </p>
        </div>

        <Link
          href="/appointments/new"
          className="inline-flex w-fit items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-bold text-white shadow-lg shadow-indigo-200 transition hover:-translate-y-0.5 hover:bg-indigo-700"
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
          <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-3xl bg-indigo-50 text-4xl">
            📅
          </div>

          <h2 className="mt-6 text-2xl font-extrabold text-slate-900">
            نوبتی برای نمایش وجود ندارد
          </h2>

          <p className="mx-auto mt-3 max-w-lg text-sm leading-7 text-slate-500">
            فیلترهای فعلی را تغییر بده یا برای یکی از بیماران،
            نوبت جدید ثبت کن.
          </p>

          <div className="mt-7 flex flex-wrap justify-center gap-3">
            {activeFiltersCount > 0 && (
              <Link
                href="/appointments"
                className="inline-flex items-center gap-2 rounded-xl bg-slate-100 px-5 py-3 text-sm font-bold text-slate-700 transition hover:bg-slate-200"
              >
                پاک‌کردن فیلترها
                <span>↻</span>
              </Link>
            )}

            <Link
              href="/appointments/new"
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-bold text-white shadow-lg shadow-indigo-200 transition hover:-translate-y-0.5 hover:bg-indigo-700"
            >
              <span className="text-lg">+</span>
              ثبت نوبت جدید
            </Link>
          </div>
        </section>
      ) : (
        <>
          {/* ======================================
              نمایش کارت‌ها در موبایل
          ====================================== */}
          <section className="grid gap-4 md:hidden">
            {appointments.map((appointment) => (
              <article
                key={appointment.id}
                className="relative overflow-hidden rounded-[24px] border border-slate-200 bg-white p-5 shadow-sm"
              >
                {/* نوار رنگی بالای کارت */}
                <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-l from-indigo-600 via-violet-500 to-cyan-400" />

                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-slate-500">
                      پزشک
                    </p>

                    <Link
                      href={`/doctors/${appointment.doctor.id}`}
                      className="mt-1 block truncate text-lg font-extrabold text-slate-900 transition hover:text-indigo-700"
                    >
                      {appointment.doctor.name}
                    </Link>

                    <p className="mt-1 text-sm font-medium text-indigo-700">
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
                  <div className="flex items-start gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-100 text-sm">
                      🧑
                    </div>

                    <div>
                      <p className="text-xs text-slate-500">
                        بیمار
                      </p>

                      <Link
                        href={`/patients/${appointment.patient.id}`}
                        className="mt-1 block text-sm font-bold text-slate-800 transition hover:text-indigo-700"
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

                  <div className="flex items-start gap-3 border-t border-slate-200 pt-4">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-violet-100 text-sm">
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
                    <div className="border-t border-slate-200 pt-4">
                      <p className="text-xs text-slate-500">
                        توضیحات
                      </p>

                      <p className="mt-1 text-sm leading-7 text-slate-700">
                        {appointment.notes}
                      </p>
                    </div>
                  )}
                </div>

                {/* تغییر وضعیت نوبت */}
                <form
                  action={updateAppointmentStatus}
                  className="mt-5 rounded-xl border border-slate-200 bg-white p-3"
                >
                  <input
                    type="hidden"
                    name="appointmentId"
                    value={appointment.id}
                  />

                  <label className="mb-2 block text-xs font-bold text-slate-600">
                    تغییر وضعیت نوبت
                  </label>

                  <div className="flex gap-2">
                    <select
                      name="status"
                      defaultValue={appointment.status}
                      className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                    >
                      {appointmentStatuses.map((status) => (
                        <option key={status} value={status}>
                          {status}
                        </option>
                      ))}
                    </select>

                    <button
                      type="submit"
                      className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-bold text-white transition hover:bg-indigo-700"
                    >
                      ذخیره
                    </button>
                  </div>
                </form>

                {/* ویرایش و حذف */}
                <div className="mt-3 grid grid-cols-2 gap-3">
                  <Link
                    href={`/appointments/${appointment.id}/edit`}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 py-3 text-sm font-bold text-white transition hover:bg-amber-600"
                  >
                    <span>✎</span>
                    ویرایش
                  </Link>

                  <DeleteAppointmentButton
                    deleteAction={deleteAppointment}
                    appointmentId={appointment.id}
                    patientName={appointment.patient.name}
                    doctorName={appointment.doctor.name}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-red-50 px-4 py-3 text-sm font-bold text-red-700 transition hover:bg-red-100"
                  />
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
                لیست نوبت‌های ثبت‌شده
              </p>

              <span className="rounded-full bg-indigo-50 px-3 py-1.5 text-xs font-bold text-indigo-700">
                {formatNumber(appointments.length)} مورد
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="min-w-[1100px] w-full text-right">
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
                      توضیحات
                    </th>

                    <th className="px-6 py-4 font-bold">
                      وضعیت فعلی
                    </th>

                    <th className="px-6 py-4 font-bold">
                      عملیات
                    </th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-100">
                  {appointments.map((appointment) => (
                    <tr
                      key={appointment.id}
                      className="transition hover:bg-indigo-50/40"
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
                              className="font-bold text-slate-900 transition hover:text-indigo-700"
                            >
                              {appointment.doctor.name}
                            </Link>

                            <p className="mt-1 text-xs font-medium text-blue-700">
                              {appointment.doctor.specialty}
                            </p>
                          </div>
                        </div>
                      </td>

                      {/* بیمار */}
                      <td className="px-6 py-5">
                        <Link
                          href={`/patients/${appointment.patient.id}`}
                          className="font-bold text-slate-800 transition hover:text-indigo-700"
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
                      <td className="whitespace-nowrap px-6 py-5">
                        <p className="text-sm font-bold text-slate-700">
                          {formatAppointmentDate(
                            appointment.appointmentDate
                          )}
                        </p>

                        <p className="mt-1 text-xs font-bold text-indigo-600">
                          ساعت{" "}
                          {formatAppointmentTime(
                            appointment.appointmentDate
                          )}
                        </p>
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
                        <div className="flex min-w-[280px] flex-col gap-3">
                          {/* فرم تغییر وضعیت */}
                          <form
                            action={updateAppointmentStatus}
                            className="flex gap-2"
                          >
                            <input
                              type="hidden"
                              name="appointmentId"
                              value={appointment.id}
                            />

                            <select
                              name="status"
                              defaultValue={appointment.status}
                              className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                            >
                              {appointmentStatuses.map(
                                (status) => (
                                  <option
                                    key={status}
                                    value={status}
                                  >
                                    {status}
                                  </option>
                                )
                              )}
                            </select>

                            <button
                              type="submit"
                              className="rounded-lg bg-indigo-600 px-3 py-2 text-sm font-bold text-white transition hover:bg-indigo-700"
                            >
                              ذخیره
                            </button>
                          </form>

                          {/* ویرایش و حذف */}
                          <div className="flex gap-2">
                            <Link
                              href={`/appointments/${appointment.id}/edit`}
                              className="inline-flex items-center gap-2 rounded-lg bg-amber-50 px-3 py-2 text-sm font-bold text-amber-700 transition hover:bg-amber-100"
                            >
                              <span>✎</span>
                              ویرایش
                            </Link>

                            <DeleteAppointmentButton
                              deleteAction={deleteAppointment}
                              appointmentId={appointment.id}
                              patientName={appointment.patient.name}
                              doctorName={appointment.doctor.name}
                              className="inline-flex items-center gap-2 rounded-lg bg-red-50 px-3 py-2 text-sm font-bold text-red-700 transition hover:bg-red-100"
                            />
                          </div>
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
    </main>
  );
}