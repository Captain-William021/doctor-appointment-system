import Link from "next/link";
import { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { prisma } from "../../../../lib/prisma";

// ======================================
// تبدیل اعداد فارسی و عربی به اعداد انگلیسی
//
// این کار باعث می‌شود شماره تماس و کد ملی
// با اعداد فارسی هم درست ذخیره و بررسی شوند.
// ======================================
function convertToEnglishDigits(value) {
  return value
    .replace(/[۰-۹]/g, (digit) =>
      "۰۱۲۳۴۵۶۷۸۹".indexOf(digit)
    )
    .replace(/[٠-٩]/g, (digit) =>
      "٠١٢٣٤٥٦٧٨٩".indexOf(digit)
    );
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
// صفحه ویرایش بیمار
// ======================================
export default async function EditPatientPage({
  params,
  searchParams,
}) {
  // در نسخه‌های جدید Next.js،
  // params و searchParams ممکن است Promise باشند.
  const { id } = await params;
  const query = await searchParams;

  // تبدیل شناسه بیمار به عدد
  const patientId = Number(id);

  // دریافت خطای احتمالی از آدرس صفحه
  const error = String(query?.error || "").trim();

  // بررسی معتبر بودن شناسه
  if (!Number.isInteger(patientId) || patientId <= 0) {
    notFound();
  }

  // دریافت اطلاعات بیمار
  const patient = await prisma.patient.findUnique({
    where: {
      id: patientId,
    },
  });

  // اگر بیمار وجود نداشت
  if (!patient) {
    notFound();
  }

  // ======================================
  // پیام‌های خطا
  // ======================================
  const errorMessages = {
    "missing-fields":
      "لطفاً نام بیمار، شماره تماس و کد ملی را کامل وارد کنید.",

    "duplicate-phone":
      "این شماره تماس قبلاً برای بیمار دیگری ثبت شده است.",

    "duplicate-national-code":
      "این کد ملی قبلاً برای بیمار دیگری ثبت شده است.",

    "duplicate-both-data":
      "شماره تماس و کد ملی واردشده قبلاً برای بیماران دیگر ثبت شده‌اند.",

    "duplicate-data":
      "شماره تماس یا کد ملی واردشده قبلاً در سامانه ثبت شده است.",
  };

  // ======================================
  // ذخیره تغییرات بیمار
  // ======================================
  async function updatePatient(formData) {
    "use server";

    // --------------------------------------
    // دریافت اطلاعات فرم و استانداردسازی اعداد
    // --------------------------------------
    const name = String(
      formData.get("name") || ""
    ).trim();

    const phone = convertToEnglishDigits(
      String(formData.get("phone") || "")
        .trim()
        .replace(/\s|-/g, "")
    );

    const nationalCode = convertToEnglishDigits(
      String(formData.get("nationalCode") || "")
        .trim()
        .replace(/\s|-/g, "")
    );

    // جلوگیری از ثبت اطلاعات ناقص
    if (!name || !phone || !nationalCode) {
      redirect(
        `/patients/${patientId}/edit?error=missing-fields`
      );
    }

    // --------------------------------------
    // بررسی شماره تماس یا کد ملی تکراری
    //
    // خود بیمار فعلی از جست‌وجو حذف می‌شود.
    // --------------------------------------
    const matchingPatients = await prisma.patient.findMany({
      where: {
        id: {
          not: patientId,
        },

        OR: [
          {
            phone,
          },
          {
            nationalCode,
          },
        ],
      },

      select: {
        phone: true,
        nationalCode: true,
      },
    });

    const duplicatePhone = matchingPatients.some(
      (otherPatient) => otherPatient.phone === phone
    );

    const duplicateNationalCode = matchingPatients.some(
      (otherPatient) =>
        otherPatient.nationalCode === nationalCode
    );

    if (duplicatePhone && duplicateNationalCode) {
      redirect(
        `/patients/${patientId}/edit?error=duplicate-both-data`
      );
    }

    if (duplicatePhone) {
      redirect(
        `/patients/${patientId}/edit?error=duplicate-phone`
      );
    }

    if (duplicateNationalCode) {
      redirect(
        `/patients/${patientId}/edit?error=duplicate-national-code`
      );
    }

    try {
      // --------------------------------------
      // ویرایش بیمار
      // --------------------------------------
      await prisma.patient.update({
        where: {
          id: patientId,
        },

        data: {
          name,
          phone,
          nationalCode,
        },
      });
    } catch (error) {
      // کنترل نهایی خطای Unique Constraint
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      ) {
        redirect(
          `/patients/${patientId}/edit?error=duplicate-data`
        );
      }

      throw error;
    }

    // --------------------------------------
    // تازه‌سازی صفحه‌های وابسته
    // --------------------------------------
    revalidatePath("/patients");
    revalidatePath(`/patients/${patientId}`);
    revalidatePath("/appointments");
    revalidatePath("/appointments/new");
    revalidatePath("/calendar");
    revalidatePath("/reports");

    // بازگشت به پرونده بیمار
    redirect(`/patients/${patientId}`);
  }

  return (
    <main
      className="min-h-screen bg-slate-100 p-4 sm:p-6 lg:p-8"
      dir="rtl"
    >
      {/* ======================================
          هدر اصلی صفحه
      ====================================== */}
      <header className="relative mb-7 overflow-hidden rounded-[28px] bg-gradient-to-l from-amber-600 via-orange-500 to-rose-500 p-6 text-white shadow-xl shadow-orange-200 sm:p-8 lg:p-10">
        {/* المان‌های تزئینی */}
        <div className="pointer-events-none absolute -top-24 -left-20 h-72 w-72 rounded-full bg-white/10 blur-2xl" />

        <div className="pointer-events-none absolute -bottom-32 right-1/3 h-80 w-80 rounded-full bg-amber-200/20 blur-3xl" />

        <div className="pointer-events-none absolute left-14 top-10 hidden h-20 w-20 rotate-12 rounded-3xl border border-white/20 bg-white/10 lg:block" />

        <div className="relative flex flex-col gap-7 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <div className="flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-medium text-orange-50 backdrop-blur-sm">
                <span className="h-2 w-2 rounded-full bg-emerald-300" />
                ویرایش اطلاعات بیمار
              </span>

              <span className="rounded-full bg-white/15 px-3 py-1.5 text-xs font-medium text-orange-50">
                پرونده شماره {patient.id}
              </span>
            </div>

            <div className="mt-5 flex items-center gap-4">
              <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-3xl border border-white/20 bg-white/10 text-3xl shadow-lg shadow-orange-950/20">
                🧑
              </div>

              <div>
                <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
                  ویرایش {patient.name}
                </h1>

                <p className="mt-2 text-sm font-medium text-orange-100 sm:text-base">
                  به‌روزرسانی مشخصات پرونده بیمار
                </p>
              </div>
            </div>

            <p className="mt-5 max-w-xl text-sm leading-7 text-orange-50 sm:text-base">
              نام، شماره تماس و کد ملی بیمار را ویرایش کن. تغییرات پس از
              ذخیره در پرونده بیمار، نوبت‌ها و گزارش‌های سامانه اعمال می‌شوند.
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            <Link
              href={`/patients/${patient.id}`}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-bold text-orange-700 shadow-lg shadow-orange-950/20 transition hover:-translate-y-0.5 hover:bg-orange-50"
            >
              <span>👤</span>
              پرونده بیمار
            </Link>

            <Link
              href="/patients"
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/25 bg-white/10 px-5 py-3 text-sm font-bold text-white backdrop-blur-sm transition hover:-translate-y-0.5 hover:bg-white/20"
            >
              <span>→</span>
              فهرست بیماران
            </Link>
          </div>
        </div>
      </header>

      {/* ======================================
          پیام خطا
      ====================================== */}
      {error && errorMessages[error] && (
        <section className="mb-6 flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-red-100 text-lg">
            !
          </span>

          <div>
            <h2 className="font-extrabold">
              ذخیره تغییرات انجام نشد
            </h2>

            <p className="mt-1 leading-7">
              {errorMessages[error]}
            </p>
          </div>
        </section>
      )}

      {/* ======================================
          فرم و اطلاعات پرونده
      ====================================== */}
      <section className="grid gap-5 xl:grid-cols-[1.1fr_0.9fr]">
        {/* فرم ویرایش */}
        <form
          action={updatePatient}
          className="overflow-hidden rounded-[26px] border border-slate-200 bg-white shadow-sm"
        >
          {/* عنوان فرم */}
          <div className="border-b border-slate-100 bg-gradient-to-l from-slate-50 to-white p-5 sm:p-6">
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-amber-100 text-xl">
                ✎
              </div>

              <div>
                <p className="text-sm font-bold text-amber-600">
                  مشخصات قابل ویرایش
                </p>

                <h2 className="mt-1 text-xl font-extrabold text-slate-900">
                  اطلاعات اصلی بیمار
                </h2>

                <p className="mt-1 text-sm leading-7 text-slate-500">
                  اطلاعات پرونده را اصلاح کن و سپس تغییرات را ذخیره کن.
                </p>
              </div>
            </div>
          </div>

          {/* فیلدهای فرم */}
          <div className="grid gap-5 p-5 sm:p-6">
            {/* نام بیمار */}
            <div>
              <label
                htmlFor="name"
                className="mb-2 block text-sm font-bold text-slate-700"
              >
                نام و نام خانوادگی بیمار
              </label>

              <input
                id="name"
                name="name"
                type="text"
                defaultValue={patient.name}
                autoComplete="name"
                required
                className="w-full rounded-xl border border-slate-300 bg-white p-3 text-sm font-medium text-slate-800 outline-none transition focus:border-amber-500 focus:ring-2 focus:ring-amber-100"
              />
            </div>

            {/* شماره تماس */}
            <div>
              <label
                htmlFor="phone"
                className="mb-2 block text-sm font-bold text-slate-700"
              >
                شماره تماس
              </label>

              <input
                id="phone"
                name="phone"
                type="tel"
                inputMode="numeric"
                dir="ltr"
                autoComplete="tel"
                defaultValue={patient.phone}
                required
                className="w-full rounded-xl border border-slate-300 bg-white p-3 text-sm font-medium text-slate-800 outline-none transition focus:border-amber-500 focus:ring-2 focus:ring-amber-100"
              />

              <p className="mt-2 text-xs text-slate-500">
                شماره تماس باید در فهرست بیماران یکتا باشد.
              </p>
            </div>

            {/* کد ملی */}
            <div>
              <label
                htmlFor="nationalCode"
                className="mb-2 block text-sm font-bold text-slate-700"
              >
                کد ملی
              </label>

              <input
                id="nationalCode"
                name="nationalCode"
                type="text"
                inputMode="numeric"
                dir="ltr"
                maxLength="10"
                defaultValue={patient.nationalCode}
                required
                className="w-full rounded-xl border border-slate-300 bg-white p-3 text-sm font-medium text-slate-800 outline-none transition focus:border-amber-500 focus:ring-2 focus:ring-amber-100"
              />

              <p className="mt-2 text-xs text-slate-500">
                اعداد فارسی و انگلیسی به‌صورت خودکار استاندارد می‌شوند.
              </p>
            </div>
          </div>

          {/* دکمه‌های فرم */}
          <div className="flex flex-col gap-4 border-t border-slate-100 bg-slate-50 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
            <p className="text-sm text-slate-500">
              با ذخیره، اطلاعات پرونده بیمار به‌روزرسانی می‌شود.
            </p>

            <div className="flex flex-wrap gap-3">
              <Link
                href={`/patients/${patient.id}`}
                className="inline-flex items-center justify-center rounded-xl bg-white px-5 py-3 text-sm font-bold text-slate-700 shadow-sm transition hover:bg-slate-100"
              >
                انصراف
              </Link>

              <button
                type="submit"
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-amber-500 px-6 py-3 text-sm font-bold text-white shadow-lg shadow-amber-200 transition hover:-translate-y-0.5 hover:bg-amber-600"
              >
                <span>✓</span>
                ذخیره تغییرات
              </button>
            </div>
          </div>
        </form>

        {/* خلاصه پرونده بیمار */}
        <aside className="relative overflow-hidden rounded-[26px] bg-gradient-to-br from-amber-600 via-orange-500 to-rose-500 p-6 text-white shadow-xl shadow-orange-200">
          <div className="pointer-events-none absolute -left-14 -top-14 h-48 w-48 rounded-full bg-white/10 blur-2xl" />

          <div className="pointer-events-none absolute -bottom-20 right-1/3 h-48 w-48 rounded-full bg-yellow-200/20 blur-3xl" />

          <div className="relative">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-white/20 bg-white/10 text-2xl">
              📁
            </div>

            <p className="mt-5 text-sm font-bold text-orange-100">
              خلاصه پرونده بیمار
            </p>

            <h2 className="mt-2 text-2xl font-extrabold">
              {patient.name}
            </h2>

            <p className="mt-2 text-sm font-medium text-orange-100">
              اطلاعات ثبت‌شده فعلی بیمار
            </p>

            <div className="mt-7 grid gap-4">
              <div className="rounded-2xl border border-white/10 bg-white/10 p-4 backdrop-blur-sm">
                <p className="text-xs text-orange-100">
                  شماره تماس فعلی
                </p>

                <p
                  className="mt-2 text-lg font-extrabold"
                  dir="ltr"
                >
                  {patient.phone}
                </p>
              </div>

              <div className="rounded-2xl border border-white/10 bg-white/10 p-4 backdrop-blur-sm">
                <p className="text-xs text-orange-100">
                  کد ملی فعلی
                </p>

                <p
                  className="mt-2 text-lg font-extrabold"
                  dir="ltr"
                >
                  {patient.nationalCode}
                </p>
              </div>

              <div className="rounded-2xl border border-white/10 bg-white/10 p-4 backdrop-blur-sm">
                <p className="text-xs text-orange-100">
                  تاریخ ایجاد پرونده
                </p>

                <p className="mt-2 text-lg font-extrabold">
                  {formatSimpleDate(patient.createdAt)}
                </p>
              </div>

              <div className="rounded-2xl border border-white/10 bg-white/10 p-4 backdrop-blur-sm">
                <p className="text-xs text-orange-100">
                  آخرین ویرایش اطلاعات
                </p>

                <p className="mt-2 text-lg font-extrabold">
                  {formatSimpleDate(patient.updatedAt)}
                </p>
              </div>
            </div>

            <Link
              href={`/patients/${patient.id}`}
              className="mt-7 inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-bold text-orange-700 shadow-lg shadow-orange-950/20 transition hover:bg-orange-50"
            >
              <span>👤</span>
              مشاهده پرونده بیمار
            </Link>
          </div>
        </aside>
      </section>
    </main>
  );
}