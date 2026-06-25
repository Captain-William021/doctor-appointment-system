import Link from "next/link";
import { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import QuickSearchForm from "../../components/QuickSearchForm";
import { prisma } from "../../lib/prisma";

// ======================================
// تبدیل رقم‌های فارسی و عربی به انگلیسی
//
// این تابع باعث می‌شود شماره تماس و کد ملی
// با رقم فارسی هم درست جست‌وجو شوند.
// ======================================
function convertToEnglishDigits(value) {
  return value
    .replace(/[۰-۹]/g, (digit) => "۰۱۲۳۴۵۶۷۸۹".indexOf(digit))
    .replace(/[٠-٩]/g, (digit) => "٠١٢٣٤٥٦٧٨٩".indexOf(digit));
}

// ======================================
// یکسان‌سازی متن جست‌وجو
//
// برای تبدیل ی عربی به ی فارسی، ک عربی به ک فارسی
// و یکدست‌شدن فاصله‌ها استفاده می‌شود.
// ======================================
function normalizeSearchText(value) {
  return convertToEnglishDigits(value)
    .replace(/ي/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/\s+/g, " ")
    .trim();
}

// ======================================
// تبدیل عدد به رقم فارسی
// ======================================
function formatNumber(number) {
  return new Intl.NumberFormat("fa-IR").format(number);
}

// ======================================
// ساخت لینک بازگشت به صفحه بیماران
//
// در صورت حذف بیمار، عبارت جست‌وجوی فعلی
// حفظ می‌شود.
// ======================================
function buildPatientsUrl(message, searchText) {
  const params = new URLSearchParams();

  if (searchText) {
    params.set("q", searchText);
  }

  if (message) {
    params.set("message", message);
  }

  const queryString = params.toString();

  return queryString
    ? `/patients?${queryString}`
    : "/patients";
}

// ======================================
// صفحه مدیریت بیماران
// ======================================
export default async function PatientsPage({ searchParams }) {
  // در Next.js جدید، searchParams ممکن است Promise باشد.
  const params = await searchParams;

  // پیام احتمالی برگشتی پس از عملیات
  const message = String(params?.message || "").trim();

  // عبارت جست‌وجوی فعلی
  const searchText = String(params?.q || "")
    .trim()
    .slice(0, 100);

  // ======================================
  // ساخت نسخه اصلی و نسخه نرمال‌شده جست‌وجو
  // ======================================
  const searchTerms = Array.from(
    new Set(
      [searchText, normalizeSearchText(searchText)].filter(Boolean)
    )
  );

  // ======================================
  // ساخت شرط جست‌وجو برای Prisma
  //
  // جست‌وجو بر اساس:
  // نام بیمار، شماره تماس و کد ملی
  // ======================================
  const patientsWhere =
    searchTerms.length > 0
      ? {
          OR: searchTerms.flatMap((term) => [
            {
              name: {
                contains: term,
              },
            },
            {
              phone: {
                contains: term,
              },
            },
            {
              nationalCode: {
                contains: term,
              },
            },
          ]),
        }
      : {};

  // ======================================
  // دریافت بیماران مطابق جست‌وجو
  // ======================================
  const patients = await prisma.patient.findMany({
    where: patientsWhere,

    include: {
      _count: {
        select: {
          appointments: true,
        },
      },
    },

    orderBy: {
      name: "asc",
    },
  });

  // ======================================
  // محاسبه آمار صفحه
  // ======================================
  const totalAppointments = patients.reduce(
    (total, patient) => total + patient._count.appointments,
    0
  );

  // تعداد بیمارانی که حداقل یک نوبت دارند
  const patientsWithAppointmentsCount = patients.filter(
    (patient) => patient._count.appointments > 0
  ).length;

  // ======================================
  // حذف بیمار
  //
  // بیمار دارای نوبت قابل حذف نیست.
  // ======================================
  async function deletePatient(formData) {
    "use server";

    // دریافت شناسه بیمار از فرم
    const patientId = Number(formData.get("patientId"));

    // بررسی معتبر بودن شناسه
    if (!Number.isInteger(patientId) || patientId <= 0) {
      redirect(buildPatientsUrl("invalid-id", searchText));
    }

    // دریافت بیمار و تعداد نوبت‌های او
    const patient = await prisma.patient.findUnique({
      where: {
        id: patientId,
      },

      include: {
        _count: {
          select: {
            appointments: true,
          },
        },
      },
    });

    // بررسی وجود بیمار
    if (!patient) {
      redirect(buildPatientsUrl("not-found", searchText));
    }

    // جلوگیری از حذف بیمار دارای نوبت
    if (patient._count.appointments > 0) {
      redirect(buildPatientsUrl("has-appointments", searchText));
    }

    try {
      // حذف بیمار
      await prisma.patient.delete({
        where: {
          id: patientId,
        },
      });
    } catch (error) {
      // بررسی خطای محدودیت ارتباطی Prisma
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2003"
      ) {
        redirect(buildPatientsUrl("has-appointments", searchText));
      }

      throw error;
    }

    // تازه‌سازی صفحه‌های وابسته
    revalidatePath("/");
    revalidatePath("/patients");
    revalidatePath("/appointments");
    revalidatePath("/appointments/new");
    revalidatePath("/calendar");
    revalidatePath("/reports");

    // بازگشت همراه پیام موفقیت
    redirect(buildPatientsUrl("deleted", searchText));
  }

  return (
    <main
      className="min-h-screen bg-slate-100 p-4 sm:p-6 lg:p-8"
      dir="rtl"
    >
      {/* ======================================
          هدر اصلی صفحه بیماران
      ====================================== */}
      <header className="relative mb-7 overflow-hidden rounded-[28px] bg-gradient-to-l from-emerald-700 via-emerald-600 to-teal-500 p-6 text-white shadow-xl shadow-emerald-200 sm:p-8">
        {/* المان‌های تزئینی پس‌زمینه */}
        <div className="pointer-events-none absolute -top-20 -left-20 h-64 w-64 rounded-full bg-white/10 blur-2xl" />

        <div className="pointer-events-none absolute -bottom-24 right-1/3 h-64 w-64 rounded-full bg-cyan-200/20 blur-3xl" />

        <div className="relative flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          {/* عنوان و توضیحات */}
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-medium text-emerald-50 backdrop-blur-sm">
              <span className="h-2 w-2 rounded-full bg-lime-300" />
              مدیریت پرونده بیماران
            </span>

            <h1 className="mt-5 text-3xl font-extrabold tracking-tight sm:text-4xl">
              بیماران مطب
            </h1>

            <p className="mt-3 max-w-2xl text-sm leading-7 text-emerald-50 sm:text-base">
              ثبت بیمار جدید، جست‌وجوی سریع، مشاهده پرونده و بررسی
              سوابق نوبت‌های هر بیمار در یک بخش منظم و یکپارچه.
            </p>
          </div>

          {/* دکمه ثبت بیمار */}
          <Link
            href="/patients/new"
            className="inline-flex w-fit items-center justify-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-bold text-emerald-700 shadow-lg shadow-emerald-900/20 transition hover:-translate-y-0.5 hover:bg-emerald-50"
          >
            <span className="text-lg leading-none">+</span>
            ثبت بیمار جدید
          </Link>
        </div>
      </header>

      {/* ======================================
          بخش جست‌وجوی سریع
      ====================================== */}
      <section className="relative mb-6 overflow-hidden rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        {/* تزئین پس‌زمینه */}
        <div className="pointer-events-none absolute -left-12 -top-12 h-40 w-40 rounded-full bg-emerald-50 blur-2xl" />

        <div className="relative">
          <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-100 text-xl">
                🔎
              </div>

              <div>
                <h2 className="text-lg font-extrabold text-slate-900">
                  جست‌وجوی سریع بیمار
                </h2>

                <p className="mt-1 text-sm text-slate-500">
                  نام بیمار، شماره تماس یا کد ملی را وارد کن.
                </p>
              </div>
            </div>

            <span className="w-fit rounded-full bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-600">
              {formatNumber(patients.length)} بیمار نمایش داده می‌شود
            </span>
          </div>

          <QuickSearchForm
            path="/patients"
            label="جست‌وجوی بیمار"
            initialValue={searchText}
            placeholder="مثلاً: علی رضایی، 0912... یا کد ملی"
          />

          {/* خلاصه نتیجه جست‌وجو */}
          {searchText && (
            <div className="mt-5 flex flex-col gap-3 rounded-xl border border-emerald-100 bg-emerald-50 p-4 text-sm text-emerald-800 sm:flex-row sm:items-center sm:justify-between">
              <p>
                <span className="font-extrabold">
                  {formatNumber(patients.length)}
                </span>{" "}
                بیمار برای عبارت{" "}
                <span className="font-extrabold">
                  «{searchText}»
                </span>{" "}
                پیدا شد.
              </p>

              <Link
                href="/patients"
                className="inline-flex w-fit items-center gap-2 font-bold text-emerald-700 transition hover:text-emerald-900"
              >
                پاک‌کردن جست‌وجو
                <span>×</span>
              </Link>
            </div>
          )}
        </div>
      </section>

      {/* ======================================
          پیام‌های وضعیت
      ====================================== */}
      {message === "deleted" && (
        <div className="mb-6 flex items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-lg">
            ✓
          </span>

          <p className="font-medium">
            بیمار با موفقیت حذف شد.
          </p>
        </div>
      )}

      {message === "updated" && (
        <div className="mb-6 flex items-center gap-3 rounded-2xl border border-blue-200 bg-blue-50 p-4 text-sm text-blue-800">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-100 text-lg">
            ✓
          </span>

          <p className="font-medium">
            اطلاعات بیمار با موفقیت ویرایش شد.
          </p>
        </div>
      )}

      {message === "has-appointments" && (
        <div className="mb-6 flex items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-lg">
            !
          </span>

          <p className="font-medium">
            این بیمار نوبت ثبت‌شده دارد و امکان حذف آن وجود ندارد.
          </p>
        </div>
      )}

      {message === "not-found" && (
        <div className="mb-6 flex items-center gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-red-100 text-lg">
            !
          </span>

          <p className="font-medium">
            بیمار موردنظر پیدا نشد.
          </p>
        </div>
      )}

      {message === "invalid-id" && (
        <div className="mb-6 flex items-center gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-red-100 text-lg">
            !
          </span>

          <p className="font-medium">
            شناسه بیمار معتبر نیست.
          </p>
        </div>
      )}

      {message === "duplicate-phone" && (
        <div className="mb-6 flex items-center gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-red-100 text-lg">
            !
          </span>

          <p className="font-medium">
            این شماره تماس قبلاً برای بیمار دیگری ثبت شده است.
          </p>
        </div>
      )}

      {message === "duplicate-national-code" && (
        <div className="mb-6 flex items-center gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-red-100 text-lg">
            !
          </span>

          <p className="font-medium">
            این کد ملی قبلاً برای بیمار دیگری ثبت شده است.
          </p>
        </div>
      )}

      {/* ======================================
          کارت‌های آماری بیماران
      ====================================== */}
      <section className="mb-9 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {/* تعداد بیماران */}
        <article className="relative overflow-hidden rounded-2xl border border-emerald-100 bg-white p-5 shadow-sm">
          <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-l from-emerald-600 to-teal-400" />

          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-slate-500">
                {searchText
                  ? "بیماران پیدا شده"
                  : "تعداد بیماران ثبت‌شده"}
              </p>

              <p className="mt-3 text-4xl font-extrabold text-emerald-600">
                {formatNumber(patients.length)}
              </p>
            </div>

            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-100 text-2xl">
              🧑‍🤝‍🧑
            </div>
          </div>

          <p className="mt-4 text-xs text-slate-500">
            تعداد بیمارانی که در فهرست فعلی نمایش داده می‌شوند.
          </p>
        </article>

        {/* مجموع نوبت‌ها */}
        <article className="relative overflow-hidden rounded-2xl border border-blue-100 bg-white p-5 shadow-sm">
          <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-l from-blue-600 to-cyan-400" />

          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-slate-500">
                {searchText
                  ? "نوبت‌های بیماران پیدا شده"
                  : "مجموع نوبت‌های بیماران"}
              </p>

              <p className="mt-3 text-4xl font-extrabold text-blue-600">
                {formatNumber(totalAppointments)}
              </p>
            </div>

            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-100 text-2xl">
              🗓️
            </div>
          </div>

          <p className="mt-4 text-xs text-slate-500">
            مجموع نوبت‌های ثبت‌شده برای بیماران این فهرست.
          </p>
        </article>

        {/* بیماران دارای نوبت */}
        <article className="relative overflow-hidden rounded-2xl border border-violet-100 bg-white p-5 shadow-sm sm:col-span-2 xl:col-span-1">
          <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-l from-violet-600 to-fuchsia-400" />

          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-slate-500">
                بیماران دارای نوبت
              </p>

              <p className="mt-3 text-4xl font-extrabold text-violet-600">
                {formatNumber(patientsWithAppointmentsCount)}
              </p>
            </div>

            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-violet-100 text-2xl">
              ✓
            </div>
          </div>

          <p className="mt-4 text-xs text-slate-500">
            بیمارانی که حداقل یک نوبت ثبت‌شده دارند.
          </p>
        </article>
      </section>

      {/* ======================================
          عنوان بخش فهرست بیماران
      ====================================== */}
      <section className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-bold text-emerald-600">
            پرونده‌های ثبت‌شده
          </p>

          <h2 className="mt-1 text-2xl font-extrabold text-slate-900">
            فهرست بیماران
          </h2>

          <p className="mt-2 text-sm text-slate-500">
            مشاهده پرونده، اطلاعات تماس، کد ملی و سوابق نوبت بیماران
          </p>
        </div>

        <Link
          href="/patients/new"
          className="inline-flex w-fit items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white shadow-lg shadow-emerald-200 transition hover:-translate-y-0.5 hover:bg-emerald-700"
        >
          <span className="text-lg leading-none">+</span>
          افزودن بیمار
        </Link>
      </section>

      {/* ======================================
          حالت خالی
      ====================================== */}
      {patients.length === 0 ? (
        <section className="rounded-[26px] border border-dashed border-slate-300 bg-white p-10 text-center shadow-sm sm:p-14">
          <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-3xl bg-emerald-50 text-4xl">
            {searchText ? "🔎" : "🧑‍🤝‍🧑"}
          </div>

          <h2 className="mt-6 text-2xl font-extrabold text-slate-900">
            {searchText
              ? "بیماری با این مشخصات پیدا نشد"
              : "هنوز بیماری ثبت نشده است"}
          </h2>

          <p className="mx-auto mt-3 max-w-lg text-sm leading-7 text-slate-500">
            {searchText
              ? "عبارت جست‌وجو را تغییر بده یا جست‌وجو را پاک کن تا تمام بیماران را ببینی."
              : "ابتدا اطلاعات اولین بیمار را ثبت کن تا بتوانی برای او نوبت تعریف کنی و پرونده مراجعه‌هایش را ببینی."}
          </p>

          {searchText ? (
            <Link
              href="/patients"
              className="mt-7 inline-flex items-center gap-2 rounded-xl bg-slate-200 px-5 py-3 text-sm font-bold text-slate-700 transition hover:bg-slate-300"
            >
              نمایش همه بیماران
              <span>←</span>
            </Link>
          ) : (
            <Link
              href="/patients/new"
              className="mt-7 inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-sm font-bold text-white shadow-lg shadow-emerald-200 transition hover:-translate-y-0.5 hover:bg-emerald-700"
            >
              <span className="text-lg">+</span>
              ثبت اولین بیمار
            </Link>
          )}
        </section>
      ) : (
        /* ======================================
            کارت‌های بیماران
        ====================================== */
        <section className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {patients.map((patient) => {
            // تعداد نوبت‌های این بیمار
            const appointmentCount = patient._count.appointments;

            // بیمار دارای نوبت قابل حذف نیست.
            const hasAppointments = appointmentCount > 0;

            return (
              <article
                key={patient.id}
                className="group relative overflow-hidden rounded-[24px] border border-slate-200 bg-white p-5 shadow-sm transition duration-200 hover:-translate-y-1 hover:border-emerald-200 hover:shadow-xl hover:shadow-slate-200"
              >
                {/* نوار رنگی بالای کارت */}
                <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-l from-emerald-600 via-teal-500 to-cyan-400" />

                {/* دایره تزئینی */}
                <div className="pointer-events-none absolute -left-12 -top-12 h-32 w-32 rounded-full bg-emerald-100/60 blur-2xl" />

                <div className="relative">
                  {/* ======================================
                      اطلاعات اصلی بیمار
                  ====================================== */}
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex min-w-0 items-center gap-3">
                      {/* آواتار بیمار */}
                      <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-100 to-teal-100 text-2xl shadow-sm">
                        🧑
                      </div>

                      <div className="min-w-0">
                        <h3 className="truncate text-lg font-extrabold text-slate-900">
                          {patient.name}
                        </h3>

                        <p className="mt-1 text-sm font-medium text-emerald-700">
                          بیمار ثبت‌شده
                        </p>
                      </div>
                    </div>

                    {/* تعداد نوبت‌ها */}
                    <span className="shrink-0 rounded-full border border-violet-100 bg-violet-50 px-3 py-1.5 text-xs font-bold text-violet-700">
                      {formatNumber(appointmentCount)} نوبت
                    </span>
                  </div>

                  {/* ======================================
                      شماره تماس و کد ملی
                  ====================================== */}
                  <div className="mt-6 grid gap-3 sm:grid-cols-2">
                    <div className="rounded-xl bg-slate-50 p-4">
                      <p className="text-xs font-medium text-slate-500">
                        شماره تماس
                      </p>

                      <p
                        className="mt-2 text-sm font-bold text-slate-800"
                        dir="ltr"
                      >
                        {patient.phone}
                      </p>
                    </div>

                    <div className="rounded-xl bg-slate-50 p-4">
                      <p className="text-xs font-medium text-slate-500">
                        کد ملی
                      </p>

                      <p
                        className="mt-2 text-sm font-bold text-slate-800"
                        dir="ltr"
                      >
                        {patient.nationalCode}
                      </p>
                    </div>
                  </div>

                  {/* ======================================
                      وضعیت نوبت‌ها
                  ====================================== */}
                  <div className="mt-3 rounded-xl border border-slate-100 bg-white px-4 py-3">
                    <p className="text-xs font-medium text-slate-500">
                      وضعیت پرونده
                    </p>

                    <p className="mt-1 text-sm font-bold text-slate-800">
                      {hasAppointments
                        ? "دارای نوبت ثبت‌شده"
                        : "بدون نوبت ثبت‌شده"}
                    </p>
                  </div>

                  {/* ======================================
                      دکمه اصلی پرونده بیمار
                  ====================================== */}
                  <Link
                    href={`/patients/${patient.id}`}
                    className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-bold text-white transition hover:bg-indigo-700"
                  >
                    <span>📁</span>
                    مشاهده پرونده بیمار
                  </Link>

                  {/* ======================================
                      دکمه‌های فرعی
                  ====================================== */}
                  <div className="mt-3 flex flex-wrap gap-2 border-t border-slate-100 pt-4">
                    <Link
                      href={`/patients/${patient.id}/edit`}
                      className="inline-flex items-center gap-2 rounded-lg bg-amber-50 px-3 py-2 text-sm font-bold text-amber-700 transition hover:bg-amber-100"
                    >
                      <span>✎</span>
                      ویرایش اطلاعات
                    </Link>

                    {hasAppointments ? (
                      <span
                        title="ابتدا نوبت‌های این بیمار را حذف یا منتقل کنید."
                        className="inline-flex cursor-not-allowed items-center gap-2 rounded-lg bg-slate-100 px-3 py-2 text-sm font-bold text-slate-400"
                      >
                        <span>⌧</span>
                        حذف ممکن نیست
                      </span>
                    ) : (
                      <form action={deletePatient}>
                        <input
                          type="hidden"
                          name="patientId"
                          value={patient.id}
                        />

                        <button
                          type="submit"
                          className="inline-flex items-center gap-2 rounded-lg bg-red-50 px-3 py-2 text-sm font-bold text-red-700 transition hover:bg-red-100"
                        >
                          <span>×</span>
                          حذف بیمار
                        </button>
                      </form>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </section>
      )}
    </main>
  );
}