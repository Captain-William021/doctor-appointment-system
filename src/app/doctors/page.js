import Link from "next/link";
import { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import QuickSearchForm from "../../components/QuickSearchForm";
import { prisma } from "../../lib/prisma";
import { requireAdmin } from "../../lib/authorization";

// ======================================
// این صفحه باید همیشه اطلاعات جدید دیتابیس را بخواند.
// ======================================
export const dynamic = "force-dynamic";

// ======================================
// تبدیل اعداد فارسی و عربی به انگلیسی
//
// برای اینکه جست‌وجوی شماره تلفن با اعداد فارسی
// هم درست کار کند.
// ======================================
function convertToEnglishDigits(value) {
  return value
    .replace(/[۰-۹]/g, (digit) => "۰۱۲۳۴۵۶۷۸۹".indexOf(digit))
    .replace(/[٠-٩]/g, (digit) => "٠١٢٣٤٥٦٧٨٩".indexOf(digit));
}

// ======================================
// یکسان‌سازی متن جست‌وجو
//
// برای بهتر شدن جست‌وجوی حروف فارسی و عربی
// مانند ی و ي یا ک و ك استفاده می‌شود.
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
// ساخت آدرس بازگشت به صفحه پزشکان
//
// عبارت جست‌وجو بعد از حذف پزشک حفظ می‌شود.
// ======================================
function buildDoctorsUrl(message, searchText) {
  const params = new URLSearchParams();

  if (searchText) {
    params.set("q", searchText);
  }

  if (message) {
    params.set("message", message);
  }

  const queryString = params.toString();

  return queryString
    ? `/doctors?${queryString}`
    : "/doctors";
}

// ======================================
// صفحه مدیریت پزشکان
// ======================================
export default async function DoctorsPage({ searchParams }) {
  // --------------------------------------
  // فقط مدیر اجازه ورود به این صفحه را دارد.
  //
  // پزشک در صورت ورود دستی به این صفحه،
  // به پنل اختصاصی خودش منتقل می‌شود.
  // --------------------------------------
  await requireAdmin();

  // در Next.js جدید searchParams ممکن است Promise باشد.
  const params = await searchParams;

  // دریافت پیام احتمالی
  const message = String(params?.message || "").trim();

  // دریافت عبارت جست‌وجو
  const searchText = String(params?.q || "")
    .trim()
    .slice(0, 100);

  // ======================================
  // ساخت نسخه اصلی و نرمال‌شده عبارت جست‌وجو
  // ======================================
  const searchTerms = Array.from(
    new Set(
      [searchText, normalizeSearchText(searchText)].filter(Boolean)
    )
  );

  // ======================================
  // ساخت شرط جست‌وجو برای Prisma
  // ======================================
  const doctorsWhere =
    searchTerms.length > 0
      ? {
          OR: searchTerms.flatMap((term) => [
            {
              name: {
                contains: term,
              },
            },
            {
              specialty: {
                contains: term,
              },
            },
            {
              phone: {
                contains: term,
              },
            },
          ]),
        }
      : {};

  // ======================================
  // دریافت پزشکان از دیتابیس
  // ======================================
  const doctors = await prisma.doctor.findMany({
    where: doctorsWhere,

    include: {
      // تعداد نوبت‌های هر پزشک
      _count: {
        select: {
          appointments: true,
        },
      },

      // بررسی اینکه پزشک حساب ورود دارد یا نه
      user: {
        select: {
          id: true,
          username: true,
        },
      },
    },

    orderBy: {
      name: "asc",
    },
  });

  // تعداد کل نوبت‌های پزشکان نمایش داده‌شده
  const totalAppointments = doctors.reduce(
    (total, doctor) => total + doctor._count.appointments,
    0
  );

  // تعداد پزشکانی که حساب ورود دارند
  const doctorsWithPanelCount = doctors.filter(
    (doctor) => doctor.user
  ).length;

  // ======================================
  // حذف پزشک
  // ======================================
  async function deleteDoctor(formData) {
    "use server";

    // --------------------------------------
    // بررسی دوباره دسترسی مدیر در سمت سرور
    //
    // فقط مخفی‌کردن دکمه حذف کافی نیست.
    // --------------------------------------
    await requireAdmin();

    // دریافت شناسه پزشک
    const doctorId = Number(formData.get("doctorId"));

    // بررسی معتبر بودن شناسه
    if (!Number.isInteger(doctorId) || doctorId <= 0) {
      redirect(buildDoctorsUrl("invalid-id", searchText));
    }

    // دریافت پزشک، تعداد نوبت‌ها و حساب ورود
    const doctor = await prisma.doctor.findUnique({
      where: {
        id: doctorId,
      },

      include: {
        _count: {
          select: {
            appointments: true,
          },
        },

        user: {
          select: {
            id: true,
          },
        },
      },
    });

    // بررسی وجود پزشک
    if (!doctor) {
      redirect(buildDoctorsUrl("not-found", searchText));
    }

    // پزشک دارای نوبت قابل حذف نیست.
    if (doctor._count.appointments > 0) {
      redirect(buildDoctorsUrl("has-appointments", searchText));
    }

    // پزشک دارای حساب ورود هم قابل حذف نیست.
    //
    // ابتدا باید حساب پنل او حذف یا غیرفعال شود.
    if (doctor.user) {
      redirect(buildDoctorsUrl("has-account", searchText));
    }

    try {
      // حذف پزشک
      await prisma.doctor.delete({
        where: {
          id: doctorId,
        },
      });
    } catch (error) {
      // خطای ارتباط با رکوردهای دیگر
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2003"
      ) {
        redirect(buildDoctorsUrl("has-appointments", searchText));
      }

      throw error;
    }

    // تازه‌سازی مسیرهای وابسته
    revalidatePath("/");
    revalidatePath("/doctors");
    revalidatePath("/appointments");
    revalidatePath("/appointments/new");
    revalidatePath("/calendar");
    revalidatePath("/reports");

    // نمایش پیام موفقیت
    redirect(buildDoctorsUrl("deleted", searchText));
  }

  return (
    <main
      className="min-h-screen bg-slate-100 p-4 sm:p-6 lg:p-8"
      dir="rtl"
    >
      {/* ======================================
          هدر اصلی صفحه
      ====================================== */}
      <header className="relative mb-7 overflow-hidden rounded-[28px] bg-gradient-to-l from-blue-700 via-indigo-600 to-cyan-500 p-6 text-white shadow-xl shadow-blue-200 sm:p-8 lg:p-10">
        <div className="pointer-events-none absolute -left-20 -top-24 h-72 w-72 rounded-full bg-white/10 blur-2xl" />

        <div className="pointer-events-none absolute -bottom-32 right-1/3 h-80 w-80 rounded-full bg-cyan-200/20 blur-3xl" />

        <div className="relative flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-medium text-blue-50 backdrop-blur-sm">
              <span className="h-2 w-2 rounded-full bg-cyan-200" />
              مدیریت تیم درمان
            </span>

            <h1 className="mt-5 text-3xl font-extrabold tracking-tight sm:text-4xl">
              پزشکان مطب
            </h1>

            <p className="mt-3 max-w-xl text-sm leading-7 text-blue-50 sm:text-base">
              ثبت پزشک، تنظیم برنامه کاری، مشاهده پرونده و ساخت حساب ورود اختصاصی برای هر پزشک
            </p>
          </div>

          <Link
            href="/doctors/new"
            className="inline-flex w-fit items-center justify-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-bold text-blue-700 shadow-lg shadow-blue-950/20 transition hover:-translate-y-0.5 hover:bg-blue-50"
          >
            <span className="text-lg">+</span>
            ثبت پزشک جدید
          </Link>
        </div>
      </header>

      {/* ======================================
          بخش جست‌وجوی سریع
      ====================================== */}
      <section className="relative mb-6 overflow-hidden rounded-[24px] border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="pointer-events-none absolute -left-10 -top-16 h-40 w-40 rounded-full bg-blue-50 blur-2xl" />

        <div className="relative">
          <div className="mb-5">
            <p className="text-sm font-bold text-blue-600">
              جست‌وجوی سریع
            </p>

            <h2 className="mt-1 text-xl font-extrabold text-slate-900">
              پزشک موردنظر را پیدا کن
            </h2>

            <p className="mt-2 text-sm text-slate-500">
              نام پزشک، تخصص یا شماره تماس را وارد کن.
            </p>
          </div>

          <QuickSearchForm
            path="/doctors"
            label="جست‌وجوی پزشک"
            initialValue={searchText}
            placeholder="مثلاً احمدی، قلب و عروق یا 0912..."
          />

          {searchText && (
            <div className="mt-5 flex flex-col gap-3 rounded-2xl border border-blue-100 bg-blue-50 p-4 text-sm text-blue-800 sm:flex-row sm:items-center sm:justify-between">
              <p>
                {formatNumber(doctors.length)} پزشک برای عبارت{" "}
                <span className="font-extrabold">
                  «{searchText}»
                </span>{" "}
                پیدا شد.
              </p>

              <Link
                href="/doctors"
                className="w-fit font-bold text-blue-700 underline underline-offset-4"
              >
                پاک‌کردن جست‌وجو
              </Link>
            </div>
          )}
        </div>
      </section>

      {/* ======================================
          پیام‌های سیستم
      ====================================== */}
      {message === "deleted" && (
        <section className="mb-6 flex items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-lg">
            ✓
          </span>

          <p className="font-bold">
            پزشک با موفقیت حذف شد.
          </p>
        </section>
      )}

      {message === "updated" && (
        <section className="mb-6 flex items-center gap-3 rounded-2xl border border-blue-200 bg-blue-50 p-4 text-sm text-blue-800">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-100 text-lg">
            ✓
          </span>

          <p className="font-bold">
            اطلاعات پزشک با موفقیت ویرایش شد.
          </p>
        </section>
      )}

      {message === "has-appointments" && (
        <section className="mb-6 flex items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-lg">
            !
          </span>

          <p className="font-bold">
            این پزشک نوبت ثبت‌شده دارد؛ ابتدا نوبت‌ها را حذف یا منتقل کن.
          </p>
        </section>
      )}

      {message === "has-account" && (
        <section className="mb-6 flex items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-lg">
            !
          </span>

          <p className="font-bold">
            این پزشک حساب پنل فعال دارد؛ ابتدا حساب ورود او را حذف یا غیرفعال کن.
          </p>
        </section>
      )}

      {message === "not-found" && (
        <section className="mb-6 flex items-center gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-red-100 text-lg">
            !
          </span>

          <p className="font-bold">
            پزشک موردنظر پیدا نشد.
          </p>
        </section>
      )}

      {message === "invalid-id" && (
        <section className="mb-6 flex items-center gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-red-100 text-lg">
            !
          </span>

          <p className="font-bold">
            شناسه پزشک معتبر نیست.
          </p>
        </section>
      )}

      {message === "duplicate-phone" && (
        <section className="mb-6 flex items-center gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-red-100 text-lg">
            !
          </span>

          <p className="font-bold">
            این شماره تماس قبلاً برای پزشک دیگری ثبت شده است.
          </p>
        </section>
      )}

      {/* ======================================
          کارت‌های آماری
      ====================================== */}
      <section className="mb-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <article className="relative overflow-hidden rounded-2xl border border-blue-100 bg-white p-5 shadow-sm">
          <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-l from-blue-600 to-cyan-400" />

          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-slate-500">
                {searchText
                  ? "پزشکان پیدا شده"
                  : "تعداد پزشکان ثبت‌شده"}
              </p>

              <p className="mt-3 text-4xl font-extrabold text-blue-600">
                {formatNumber(doctors.length)}
              </p>
            </div>

            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-100 text-2xl">
              ⚕
            </div>
          </div>
        </article>

        <article className="relative overflow-hidden rounded-2xl border border-indigo-100 bg-white p-5 shadow-sm">
          <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-l from-indigo-600 to-violet-400" />

          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-slate-500">
                مجموع نوبت‌های پزشکان
              </p>

              <p className="mt-3 text-4xl font-extrabold text-indigo-600">
                {formatNumber(totalAppointments)}
              </p>
            </div>

            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-100 text-2xl">
              ◷
            </div>
          </div>
        </article>

        <article className="relative overflow-hidden rounded-2xl border border-emerald-100 bg-white p-5 shadow-sm">
          <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-l from-emerald-600 to-teal-400" />

          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-slate-500">
                پزشکان دارای حساب پنل
              </p>

              <p className="mt-3 text-4xl font-extrabold text-emerald-600">
                {formatNumber(doctorsWithPanelCount)}
              </p>
            </div>

            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-100 text-2xl">
              🔐
            </div>
          </div>
        </article>
      </section>

      {/* ======================================
          حالت خالی
      ====================================== */}
      {doctors.length === 0 ? (
        <section className="rounded-[26px] border border-dashed border-slate-300 bg-white p-10 text-center shadow-sm">
          <div className="text-5xl">
            {searchText ? "🔎" : "👨‍⚕️"}
          </div>

          <h2 className="mt-5 text-xl font-extrabold text-slate-900">
            {searchText
              ? "پزشکی با این مشخصات پیدا نشد"
              : "هنوز پزشکی ثبت نشده است"}
          </h2>

          <p className="mx-auto mt-3 max-w-md text-sm leading-7 text-slate-500">
            {searchText
              ? "عبارت جست‌وجو را تغییر بده یا جست‌وجو را پاک کن."
              : "ابتدا اطلاعات اولین پزشک مطب را ثبت کن تا بتوانی برای او برنامه کاری و نوبت تعریف کنی."}
          </p>

          {searchText ? (
            <Link
              href="/doctors"
              className="mt-6 inline-flex rounded-xl bg-slate-200 px-5 py-3 text-sm font-bold text-slate-700 transition hover:bg-slate-300"
            >
              نمایش همه پزشکان
            </Link>
          ) : (
            <Link
              href="/doctors/new"
              className="mt-6 inline-flex rounded-xl bg-blue-600 px-5 py-3 text-sm font-bold text-white transition hover:bg-blue-700"
            >
              ثبت اولین پزشک
            </Link>
          )}
        </section>
      ) : (
        /* ======================================
            کارت‌های پزشکان
        ====================================== */
        <section className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {doctors.map((doctor) => {
            // تعداد نوبت‌های این پزشک
            const appointmentCount = doctor._count.appointments;

            // پزشک دارای نوبت قابل حذف نیست.
            const hasAppointments = appointmentCount > 0;

            // پزشک دارای حساب پنل هم قابل حذف نیست.
            const hasAccount = Boolean(doctor.user);

            return (
              <article
                key={doctor.id}
                className="group relative overflow-hidden rounded-[24px] border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-1 hover:shadow-lg hover:shadow-blue-100"
              >
                <div className="pointer-events-none absolute -left-12 -top-12 h-32 w-32 rounded-full bg-blue-50 transition group-hover:scale-125" />

                <div className="relative">
                  {/* اطلاعات اصلی پزشک */}
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-blue-100 text-xl">
                        👨‍⚕️
                      </div>

                      <div className="min-w-0">
                        <h2 className="truncate text-lg font-extrabold text-slate-900">
                          {doctor.name}
                        </h2>

                        <p className="mt-1 truncate text-sm font-bold text-blue-700">
                          {doctor.specialty}
                        </p>
                      </div>
                    </div>

                    <span className="shrink-0 rounded-full bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-600">
                      {formatNumber(appointmentCount)} نوبت
                    </span>
                  </div>

                  {/* شماره تماس */}
                  <div className="mt-5 rounded-2xl bg-slate-50 p-4">
                    <p className="text-xs text-slate-500">
                      شماره تماس
                    </p>

                    <p
                      className="mt-2 text-sm font-bold text-slate-800"
                      dir="ltr"
                    >
                      {doctor.phone}
                    </p>
                  </div>

                  {/* وضعیت حساب پنل */}
                  <div
                    className={`mt-3 flex items-center justify-between rounded-2xl border p-3 ${
                      hasAccount
                        ? "border-emerald-100 bg-emerald-50"
                        : "border-amber-100 bg-amber-50"
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span className="text-lg">
                        {hasAccount ? "🔐" : "⚠"}
                      </span>

                      <div>
                        <p
                          className={`text-xs font-extrabold ${
                            hasAccount
                              ? "text-emerald-800"
                              : "text-amber-800"
                          }`}
                        >
                          {hasAccount
                            ? "حساب پنل فعال"
                            : "بدون حساب ورود"}
                        </p>

                        {hasAccount && (
                          <p
                            className="mt-1 text-xs text-emerald-700"
                            dir="ltr"
                          >
                            {doctor.user.username}
                          </p>
                        )}
                      </div>
                    </div>

                    <Link
                      href={`/doctors/${doctor.id}/account`}
                      className={`rounded-xl px-3 py-2 text-xs font-bold transition ${
                        hasAccount
                          ? "bg-emerald-600 text-white hover:bg-emerald-700"
                          : "bg-amber-500 text-white hover:bg-amber-600"
                      }`}
                    >
                      {hasAccount ? "مدیریت حساب" : "ساخت حساب"}
                    </Link>
                  </div>

                  {/* دکمه‌های عملیات */}
                  <div className="mt-5 flex flex-wrap gap-2">
                    <Link
                      href={`/doctors/${doctor.id}`}
                      className="rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-violet-700"
                    >
                      پرونده
                    </Link>

                    <Link
                      href={`/doctors/${doctor.id}/schedule`}
                      className="rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-indigo-700"
                    >
                      برنامه کاری
                    </Link>

                    <Link
                      href={`/doctors/${doctor.id}/account`}
                      className="rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-emerald-700"
                    >
                      حساب پنل
                    </Link>

                    <Link
                      href={`/doctors/${doctor.id}/edit`}
                      className="rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-amber-600"
                    >
                      ویرایش
                    </Link>

                    {hasAppointments || hasAccount ? (
                      <button
                        type="button"
                        disabled
                        title={
                          hasAccount
                            ? "ابتدا حساب ورود پزشک را حذف یا غیرفعال کنید."
                            : "ابتدا نوبت‌های این پزشک را حذف یا منتقل کنید."
                        }
                        className="cursor-not-allowed rounded-xl bg-slate-200 px-4 py-2.5 text-sm font-bold text-slate-500"
                      >
                        حذف ممکن نیست
                      </button>
                    ) : (
                      <form action={deleteDoctor}>
                        <input
                          type="hidden"
                          name="doctorId"
                          value={doctor.id}
                        />

                        <button
                          type="submit"
                          className="rounded-xl bg-red-600 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-red-700"
                        >
                          حذف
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