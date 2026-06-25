import Link from "next/link";
import { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "../../../lib/prisma";

// ======================================
// صفحه ثبت پزشک جدید
// ======================================
export default async function NewDoctorPage({ searchParams }) {
  // در نسخه‌های جدید Next.js،
  // searchParams ممکن است Promise باشد.
  const query = await searchParams;

  // دریافت خطای احتمالی از آدرس صفحه
  const error = String(query?.error || "").trim();

  // ======================================
  // پیام‌های خطا
  // ======================================
  const errorMessages = {
    "missing-fields":
      "لطفاً نام پزشک، تخصص و شماره تماس را کامل وارد کنید.",

    "duplicate-phone":
      "این شماره تماس قبلاً برای پزشک دیگری ثبت شده است.",
  };

  // ======================================
  // ثبت پزشک جدید
  // ======================================
  async function createDoctor(formData) {
    "use server";

    // دریافت و تمیزکردن اطلاعات فرم
    const name = String(
      formData.get("name") || ""
    ).trim();

    const specialty = String(
      formData.get("specialty") || ""
    ).trim();

    const phone = String(
      formData.get("phone") || ""
    ).trim();

    // جلوگیری از ثبت اطلاعات ناقص
    if (!name || !specialty || !phone) {
      redirect("/doctors/new?error=missing-fields");
    }

    try {
      // ثبت پزشک در دیتابیس
      await prisma.doctor.create({
        data: {
          name,
          specialty,
          phone,
        },
      });
    } catch (error) {
      // خطای شماره تماس تکراری
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      ) {
        redirect("/doctors/new?error=duplicate-phone");
      }

      throw error;
    }

    // ======================================
    // تازه‌سازی صفحه‌های وابسته
    // ======================================
    revalidatePath("/doctors");
    revalidatePath("/appointments");
    revalidatePath("/appointments/new");
    revalidatePath("/calendar");
    revalidatePath("/reports");

    // بازگشت به لیست پزشکان
    redirect("/doctors?message=created");
  }

  return (
    <main
      className="min-h-screen bg-slate-100 p-4 sm:p-6 lg:p-8"
      dir="rtl"
    >
      {/* ======================================
          هدر اصلی صفحه
      ====================================== */}
      <header className="relative mb-7 overflow-hidden rounded-[28px] bg-gradient-to-l from-blue-800 via-indigo-700 to-cyan-600 p-6 text-white shadow-xl shadow-indigo-200 sm:p-8 lg:p-10">
        {/* المان‌های تزئینی */}
        <div className="pointer-events-none absolute -top-24 -left-20 h-72 w-72 rounded-full bg-white/10 blur-2xl" />

        <div className="pointer-events-none absolute -bottom-32 right-1/3 h-80 w-80 rounded-full bg-cyan-200/20 blur-3xl" />

        <div className="pointer-events-none absolute left-14 top-10 hidden h-20 w-20 rotate-12 rounded-3xl border border-white/20 bg-white/10 lg:block" />

        <div className="relative flex flex-col gap-7 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-medium text-indigo-50 backdrop-blur-sm">
              <span className="h-2 w-2 rounded-full bg-emerald-300" />
              مدیریت کادر درمان
            </div>

            <div className="mt-5 flex items-center gap-4">
              <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-3xl border border-white/20 bg-white/10 text-3xl shadow-lg shadow-indigo-950/20">
                👨‍⚕️
              </div>

              <div>
                <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
                  افزودن پزشک جدید
                </h1>

                <p className="mt-2 text-sm font-medium text-cyan-100 sm:text-base">
                  ثبت عضو جدید در فهرست پزشکان مطب
                </p>
              </div>
            </div>

            <p className="mt-5 max-w-xl text-sm leading-7 text-indigo-50 sm:text-base">
              اطلاعات اصلی پزشک را ثبت کن. بعد از ثبت، می‌توانی برنامه
              کاری هفتگی و ساعت‌های ویزیت او را هم تنظیم کنی.
            </p>
          </div>

          <Link
            href="/doctors"
            className="inline-flex w-fit items-center justify-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-bold text-indigo-700 shadow-lg shadow-indigo-950/20 transition hover:-translate-y-0.5 hover:bg-indigo-50"
          >
            <span>→</span>
            بازگشت به پزشکان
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
              ثبت پزشک انجام نشد
            </h2>

            <p className="mt-1 leading-7">
              {errorMessages[error]}
            </p>
          </div>
        </section>
      )}

      {/* ======================================
          فرم و بخش راهنما
      ====================================== */}
      <section className="grid gap-5 xl:grid-cols-[1.1fr_0.9fr]">
        {/* فرم ثبت پزشک */}
        <form
          action={createDoctor}
          className="overflow-hidden rounded-[26px] border border-slate-200 bg-white shadow-sm"
        >
          {/* عنوان فرم */}
          <div className="border-b border-slate-100 bg-gradient-to-l from-slate-50 to-white p-5 sm:p-6">
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-blue-100 text-xl">
                +
              </div>

              <div>
                <p className="text-sm font-bold text-blue-600">
                  اطلاعات اولیه پزشک
                </p>

                <h2 className="mt-1 text-xl font-extrabold text-slate-900">
                  مشخصات پزشک جدید
                </h2>

                <p className="mt-1 text-sm leading-7 text-slate-500">
                  هر سه فیلد زیر برای ساخت پرونده پزشک ضروری هستند.
                </p>
              </div>
            </div>
          </div>

          {/* فیلدهای فرم */}
          <div className="grid gap-5 p-5 sm:p-6">
            {/* نام پزشک */}
            <div>
              <label
                htmlFor="name"
                className="mb-2 block text-sm font-bold text-slate-700"
              >
                نام پزشک
              </label>

              <input
                id="name"
                name="name"
                type="text"
                autoComplete="name"
                placeholder="مثال: دکتر محمدی"
                required
                className="w-full rounded-xl border border-slate-300 bg-white p-3 text-sm font-medium text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
              />
            </div>

            {/* تخصص */}
            <div>
              <label
                htmlFor="specialty"
                className="mb-2 block text-sm font-bold text-slate-700"
              >
                تخصص
              </label>

              <input
                id="specialty"
                name="specialty"
                type="text"
                placeholder="مثال: قلب و عروق"
                required
                className="w-full rounded-xl border border-slate-300 bg-white p-3 text-sm font-medium text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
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
                dir="ltr"
                inputMode="tel"
                autoComplete="tel"
                placeholder="09121234567"
                required
                className="w-full rounded-xl border border-slate-300 bg-white p-3 text-sm font-medium text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
              />

              <p className="mt-2 text-xs text-slate-500">
                شماره تماس برای هر پزشک باید یکتا باشد.
              </p>
            </div>
          </div>

          {/* دکمه‌های فرم */}
          <div className="flex flex-col gap-4 border-t border-slate-100 bg-slate-50 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
            <p className="text-sm text-slate-500">
              بعد از ثبت، برنامه کاری پزشک را تنظیم کن.
            </p>

            <div className="flex flex-wrap gap-3">
              <Link
                href="/doctors"
                className="inline-flex items-center justify-center rounded-xl bg-white px-5 py-3 text-sm font-bold text-slate-700 shadow-sm transition hover:bg-slate-100"
              >
                انصراف
              </Link>

              <button
                type="submit"
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-6 py-3 text-sm font-bold text-white shadow-lg shadow-indigo-200 transition hover:-translate-y-0.5 hover:bg-indigo-700"
              >
                <span>✓</span>
                ثبت پزشک
              </button>
            </div>
          </div>
        </form>

        {/* بخش راهنما */}
        <aside className="relative overflow-hidden rounded-[26px] bg-gradient-to-br from-indigo-700 via-blue-700 to-cyan-700 p-6 text-white shadow-xl shadow-indigo-200">
          <div className="pointer-events-none absolute -left-14 -top-14 h-48 w-48 rounded-full bg-white/10 blur-2xl" />

          <div className="pointer-events-none absolute -bottom-20 right-1/3 h-48 w-48 rounded-full bg-cyan-200/20 blur-3xl" />

          <div className="relative">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-white/20 bg-white/10 text-2xl">
              💡
            </div>

            <p className="mt-5 text-sm font-bold text-cyan-100">
              راهنمای ثبت پزشک
            </p>

            <h2 className="mt-2 text-2xl font-extrabold">
              بعد از ثبت چه کارهایی انجام می‌شود؟
            </h2>

            <div className="mt-7 grid gap-4">
              <div className="rounded-2xl border border-white/10 bg-white/10 p-4 backdrop-blur-sm">
                <p className="font-extrabold">
                  ۱. ساخت پرونده پزشک
                </p>

                <p className="mt-2 text-sm leading-7 text-indigo-100">
                  نام، تخصص و شماره تماس پزشک در سامانه ذخیره می‌شود.
                </p>
              </div>

              <div className="rounded-2xl border border-white/10 bg-white/10 p-4 backdrop-blur-sm">
                <p className="font-extrabold">
                  ۲. تنظیم برنامه کاری
                </p>

                <p className="mt-2 text-sm leading-7 text-indigo-100">
                  روزهای حضور، ساعت شروع و پایان ویزیت و مدت هر نوبت را تعیین می‌کنی.
                </p>
              </div>

              <div className="rounded-2xl border border-white/10 bg-white/10 p-4 backdrop-blur-sm">
                <p className="font-extrabold">
                  ۳. شروع نوبت‌دهی هوشمند
                </p>

                <p className="mt-2 text-sm leading-7 text-indigo-100">
                  ساعت‌های آزاد این پزشک در فرم ثبت نوبت به‌صورت خودکار نمایش داده می‌شوند.
                </p>
              </div>
            </div>

            <Link
              href="/doctors"
              className="mt-7 inline-flex items-center gap-2 text-sm font-bold text-cyan-100 transition hover:text-white"
            >
              مشاهده فهرست پزشکان
              <span>←</span>
            </Link>
          </div>
        </aside>
      </section>
    </main>
  );
}