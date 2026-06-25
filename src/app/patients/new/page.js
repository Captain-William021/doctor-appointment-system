import Link from "next/link";
import { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "../../../lib/prisma";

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
// صفحه ثبت بیمار جدید
// ======================================
export default async function NewPatientPage({
  searchParams,
}) {
  // در نسخه‌های جدید Next.js،
  // searchParams ممکن است Promise باشد.
  const params = await searchParams;

  // دریافت نوع خطا از آدرس صفحه
  const error = String(params?.error || "").trim();

  // ======================================
  // متن خطاهای قابل نمایش به کاربر
  // ======================================
  const errorMessages = {
    "missing-fields":
      "لطفاً نام بیمار، شماره تماس و کد ملی را کامل وارد کنید.",

    "duplicate-phone":
      "این شماره تماس قبلاً برای بیمار دیگری در سامانه ثبت شده است.",

    "duplicate-national-code":
      "این کد ملی قبلاً برای بیمار دیگری در سامانه ثبت شده است.",

    "duplicate-patient":
      "این بیمار قبلاً با همین شماره تماس و کد ملی در سامانه ثبت شده است. برای تغییر اطلاعات، از بخش بیماران وارد پرونده بیمار شوید.",

    "duplicate-both-data":
      "شماره تماس و کد ملی واردشده قبلاً در سامانه وجود دارند. لطفاً اطلاعات بیمار را بررسی کنید.",

    "duplicate-data":
      "شماره تماس یا کد ملی واردشده قبلاً در سامانه ثبت شده است.",
  };

  // ======================================
  // ثبت بیمار جدید در دیتابیس
  // ======================================
  async function createPatient(formData) {
    "use server";

    // --------------------------------------
    // دریافت اطلاعات واردشده در فرم
    // --------------------------------------
    const name = String(
      formData.get("name") || ""
    ).trim();

    // شماره تماس را تمیز و اعداد فارسی را انگلیسی می‌کنیم.
    const phone = convertToEnglishDigits(
      String(formData.get("phone") || "")
        .trim()
        .replace(/\s|-/g, "")
    );

    // کد ملی را تمیز و اعداد فارسی را انگلیسی می‌کنیم.
    const nationalCode = convertToEnglishDigits(
      String(formData.get("nationalCode") || "")
        .trim()
        .replace(/\s|-/g, "")
    );

    // --------------------------------------
    // بررسی خالی نبودن فیلدهای ضروری
    // --------------------------------------
    if (!name || !phone || !nationalCode) {
      redirect("/patients/new?error=missing-fields");
    }

    // --------------------------------------
    // بررسی وجود بیمار با شماره تماس یا کد ملی مشابه
    // --------------------------------------
    const matchingPatients = await prisma.patient.findMany({
      where: {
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
        id: true,
        phone: true,
        nationalCode: true,
      },
    });

    // بررسی اینکه شماره تماس تکراری است یا نه
    const duplicatePhone = matchingPatients.some(
      (patient) => patient.phone === phone
    );

    // بررسی اینکه کد ملی تکراری است یا نه
    const duplicateNationalCode = matchingPatients.some(
      (patient) => patient.nationalCode === nationalCode
    );

    // بررسی اینکه هر دو مورد متعلق به یک بیمار قبلی هستند یا نه
    const exactSamePatient = matchingPatients.some(
      (patient) =>
        patient.phone === phone &&
        patient.nationalCode === nationalCode
    );

    // --------------------------------------
    // نمایش پیام مناسب براساس نوع تکراری بودن
    // --------------------------------------
    if (exactSamePatient) {
      redirect("/patients/new?error=duplicate-patient");
    }

    if (duplicatePhone && duplicateNationalCode) {
      redirect("/patients/new?error=duplicate-both-data");
    }

    if (duplicatePhone) {
      redirect("/patients/new?error=duplicate-phone");
    }

    if (duplicateNationalCode) {
      redirect(
        "/patients/new?error=duplicate-national-code"
      );
    }

    try {
      // --------------------------------------
      // ساخت بیمار جدید در دیتابیس
      // --------------------------------------
      const createdPatient = await prisma.patient.create({
        data: {
          name,
          phone,
          nationalCode,
        },
      });

      // --------------------------------------
      // تازه‌سازی صفحه‌های وابسته
      // --------------------------------------
      revalidatePath("/patients");
      revalidatePath(`/patients/${createdPatient.id}`);
      revalidatePath("/appointments");
      revalidatePath("/appointments/new");
      revalidatePath("/calendar");
      revalidatePath("/reports");
    } catch (error) {
      // --------------------------------------
      // کنترل نهایی خطای Unique Constraint
      // --------------------------------------
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      ) {
        redirect("/patients/new?error=duplicate-data");
      }

      throw error;
    }

    // بعد از ثبت موفق، به صفحه بیماران منتقل می‌شویم.
    redirect("/patients?message=created");
  }

  return (
    <main
      className="min-h-screen bg-slate-100 p-4 sm:p-6 lg:p-8"
      dir="rtl"
    >
      {/* ======================================
          هدر اصلی صفحه
      ====================================== */}
      <header className="relative mb-7 overflow-hidden rounded-[28px] bg-gradient-to-l from-emerald-700 via-teal-600 to-cyan-600 p-6 text-white shadow-xl shadow-emerald-200 sm:p-8 lg:p-10">
        {/* المان‌های تزئینی */}
        <div className="pointer-events-none absolute -top-24 -left-20 h-72 w-72 rounded-full bg-white/10 blur-2xl" />

        <div className="pointer-events-none absolute -bottom-32 right-1/3 h-80 w-80 rounded-full bg-cyan-200/20 blur-3xl" />

        <div className="pointer-events-none absolute left-14 top-10 hidden h-20 w-20 rotate-12 rounded-3xl border border-white/20 bg-white/10 lg:block" />

        <div className="relative flex flex-col gap-7 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-medium text-emerald-50 backdrop-blur-sm">
              <span className="h-2 w-2 rounded-full bg-lime-300" />
              مدیریت پرونده بیماران
            </div>

            <div className="mt-5 flex items-center gap-4">
              <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-3xl border border-white/20 bg-white/10 text-3xl shadow-lg shadow-emerald-950/20">
                🧑
              </div>

              <div>
                <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
                  افزودن بیمار جدید
                </h1>

                <p className="mt-2 text-sm font-medium text-emerald-100 sm:text-base">
                  ساخت پرونده جدید در سامانه مطب
                </p>
              </div>
            </div>

            <p className="mt-5 max-w-xl text-sm leading-7 text-emerald-50 sm:text-base">
              اطلاعات اصلی بیمار را ثبت کن. بعد از ثبت، بیمار بلافاصله
              در فهرست بیماران و فرم ثبت نوبت قابل انتخاب خواهد بود.
            </p>
          </div>

          <Link
            href="/patients"
            className="inline-flex w-fit items-center justify-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-bold text-emerald-700 shadow-lg shadow-emerald-950/20 transition hover:-translate-y-0.5 hover:bg-emerald-50"
          >
            <span>→</span>
            بازگشت به بیماران
          </Link>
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
              ثبت بیمار انجام نشد
            </h2>

            <p className="mt-1 leading-7">
              {errorMessages[error]}
            </p>
          </div>
        </section>
      )}

      {/* ======================================
          فرم ثبت و بخش راهنما
      ====================================== */}
      <section className="grid gap-5 xl:grid-cols-[1.1fr_0.9fr]">
        {/* فرم ثبت بیمار */}
        <form
          action={createPatient}
          className="overflow-hidden rounded-[26px] border border-slate-200 bg-white shadow-sm"
        >
          {/* عنوان فرم */}
          <div className="border-b border-slate-100 bg-gradient-to-l from-slate-50 to-white p-5 sm:p-6">
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-100 text-xl">
                +
              </div>

              <div>
                <p className="text-sm font-bold text-emerald-600">
                  اطلاعات اولیه بیمار
                </p>

                <h2 className="mt-1 text-xl font-extrabold text-slate-900">
                  مشخصات پرونده جدید
                </h2>

                <p className="mt-1 text-sm leading-7 text-slate-500">
                  همه فیلدها برای ساخت پرونده بیمار ضروری هستند.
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
                autoComplete="name"
                placeholder="مثال: علی رضایی"
                required
                className="w-full rounded-xl border border-slate-300 bg-white p-3 text-sm font-medium text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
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
                placeholder="09123456789"
                required
                className="w-full rounded-xl border border-slate-300 bg-white p-3 text-sm font-medium text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
              />

              <p className="mt-2 text-xs text-slate-500">
                شماره تماس برای هر بیمار باید یکتا باشد.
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
                placeholder="کد ملی ۱۰ رقمی"
                required
                className="w-full rounded-xl border border-slate-300 bg-white p-3 text-sm font-medium text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
              />

              <p className="mt-2 text-xs text-slate-500">
                اعداد فارسی و انگلیسی هر دو قابل ثبت هستند.
              </p>
            </div>
          </div>

          {/* دکمه‌های فرم */}
          <div className="flex flex-col gap-4 border-t border-slate-100 bg-slate-50 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
            <p className="text-sm text-slate-500">
              پس از ثبت، می‌توانی برای بیمار نوبت جدید بسازی.
            </p>

            <div className="flex flex-wrap gap-3">
              <Link
                href="/patients"
                className="inline-flex items-center justify-center rounded-xl bg-white px-5 py-3 text-sm font-bold text-slate-700 shadow-sm transition hover:bg-slate-100"
              >
                انصراف
              </Link>

              <button
                type="submit"
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-6 py-3 text-sm font-bold text-white shadow-lg shadow-emerald-200 transition hover:-translate-y-0.5 hover:bg-emerald-700"
              >
                <span>✓</span>
                ثبت بیمار
              </button>
            </div>
          </div>
        </form>

        {/* بخش راهنما */}
        <aside className="relative overflow-hidden rounded-[26px] bg-gradient-to-br from-emerald-700 via-teal-700 to-cyan-700 p-6 text-white shadow-xl shadow-emerald-200">
          <div className="pointer-events-none absolute -left-14 -top-14 h-48 w-48 rounded-full bg-white/10 blur-2xl" />

          <div className="pointer-events-none absolute -bottom-20 right-1/3 h-48 w-48 rounded-full bg-lime-200/20 blur-3xl" />

          <div className="relative">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-white/20 bg-white/10 text-2xl">
              💡
            </div>

            <p className="mt-5 text-sm font-bold text-emerald-100">
              راهنمای ساخت پرونده
            </p>

            <h2 className="mt-2 text-2xl font-extrabold">
              بعد از ثبت بیمار چه اتفاقی می‌افتد؟
            </h2>

            <div className="mt-7 grid gap-4">
              <div className="rounded-2xl border border-white/10 bg-white/10 p-4 backdrop-blur-sm">
                <p className="font-extrabold">
                  ۱. ایجاد پرونده بیمار
                </p>

                <p className="mt-2 text-sm leading-7 text-emerald-100">
                  نام، شماره تماس و کد ملی بیمار به‌صورت یکتا در سامانه ذخیره می‌شود.
                </p>
              </div>

              <div className="rounded-2xl border border-white/10 bg-white/10 p-4 backdrop-blur-sm">
                <p className="font-extrabold">
                  ۲. دسترسی به پرونده شخصی
                </p>

                <p className="mt-2 text-sm leading-7 text-emerald-100">
                  از صفحه بیماران می‌توانی وارد پرونده بیمار شوی و سابقه نوبت‌های او را ببینی.
                </p>
              </div>

              <div className="rounded-2xl border border-white/10 bg-white/10 p-4 backdrop-blur-sm">
                <p className="font-extrabold">
                  ۳. ثبت نوبت هوشمند
                </p>

                <p className="mt-2 text-sm leading-7 text-emerald-100">
                  بیمار جدید فوراً در فرم ثبت نوبت قابل انتخاب خواهد بود.
                </p>
              </div>
            </div>

            <Link
              href="/patients"
              className="mt-7 inline-flex items-center gap-2 text-sm font-bold text-emerald-100 transition hover:text-white"
            >
              مشاهده فهرست بیماران
              <span>←</span>
            </Link>
          </div>
        </aside>
      </section>
    </main>
  );
}