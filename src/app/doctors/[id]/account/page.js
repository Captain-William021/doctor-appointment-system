import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import bcrypt from "bcryptjs";

import { prisma } from "../../../../lib/prisma";
import { requireAdmin } from "../../../../lib/authorization";

// ======================================
// این صفحه همیشه اطلاعات تازه را از دیتابیس می‌خواند.
// ======================================
export const dynamic = "force-dynamic";

// ======================================
// ساخت آدرس همین صفحه همراه پیام
// ======================================
function buildAccountUrl(doctorId, message) {
  const params = new URLSearchParams();

  if (message) {
    params.set("message", message);
  }

  const query = params.toString();

  return `/doctors/${doctorId}/account${
    query ? `?${query}` : ""
  }`;
}

// ======================================
// نمایش تاریخ به فارسی
// ======================================
function formatDate(date) {
  return new Intl.DateTimeFormat("fa-IR", {
    timeZone: "Asia/Tehran",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(date));
}

// ======================================
// صفحه ساخت یا ویرایش حساب پزشک
// ======================================
export default async function DoctorAccountPage({
  params,
  searchParams,
}) {
  // --------------------------------------
  // فقط مدیر اجازه ورود به این صفحه را دارد.
  // --------------------------------------
  await requireAdmin();

  // دریافت شناسه پزشک از آدرس
  const { id } = await params;

  const doctorId = Number(id);

  // بررسی معتبر بودن شناسه
  if (!Number.isInteger(doctorId) || doctorId <= 0) {
    notFound();
  }

  // دریافت پیام احتمالی از آدرس
  const query = await searchParams;

  const message = String(query?.message || "").trim();

  // --------------------------------------
  // دریافت اطلاعات پزشک و حساب ورود او
  // --------------------------------------
  const doctor = await prisma.doctor.findUnique({
    where: {
      id: doctorId,
    },

    include: {
      user: {
        select: {
          id: true,
          username: true,
          createdAt: true,
          updatedAt: true,
        },
      },
    },
  });

  // اگر پزشک پیدا نشد
  if (!doctor) {
    notFound();
  }

  // ======================================
  // ساخت یا به‌روزرسانی حساب پزشک
  // ======================================
  async function saveDoctorAccount(formData) {
    "use server";

    // --------------------------------------
    // بررسی دوباره نقش مدیر در سمت سرور
    //
    // فقط مخفی بودن دکمه کافی نیست.
    // این بررسی جلوی ارسال دستی فرم توسط کاربر غیرمجاز را می‌گیرد.
    // --------------------------------------
    await requireAdmin();

    // دریافت اطلاعات فرم
    const username = String(
      formData.get("username") || ""
    )
      .trim()
      .toLowerCase();

    const password = String(
      formData.get("password") || ""
    );

    // --------------------------------------
    // اعتبارسنجی نام کاربری
    //
    // فقط حروف انگلیسی، عدد، نقطه، خط تیره و زیرخط مجاز است.
    // نمونه درست:
    // doctor.rezaei
    // dr_ahmadi
    // --------------------------------------
    const validUsername =
      /^[a-z0-9._-]{3,50}$/.test(username);

    if (!validUsername) {
      redirect(
        buildAccountUrl(doctorId, "invalid-username")
      );
    }

    // --------------------------------------
    // اعتبارسنجی رمز عبور
    //
    // bcrypt حداکثر 72 کاراکتر را پردازش می‌کند.
    // --------------------------------------
    if (password.length < 6 || password.length > 72) {
      redirect(
        buildAccountUrl(doctorId, "invalid-password")
      );
    }

    // بررسی وجود پزشک
    const currentDoctor = await prisma.doctor.findUnique({
      where: {
        id: doctorId,
      },

      select: {
        id: true,
      },
    });

    if (!currentDoctor) {
      notFound();
    }

    // --------------------------------------
    // بررسی تکراری نبودن نام کاربری
    //
    // نام کاربری می‌تواند متعلق به حساب همین پزشک باشد،
    // اما نباید متعلق به مدیر یا پزشک دیگری باشد.
    // --------------------------------------
    const usernameOwner = await prisma.user.findUnique({
      where: {
        username,
      },

      select: {
        id: true,
        doctorId: true,
      },
    });

    if (
      usernameOwner &&
      usernameOwner.doctorId !== doctorId
    ) {
      redirect(
        buildAccountUrl(doctorId, "username-taken")
      );
    }

    // --------------------------------------
    // هش‌کردن رمز عبور
    //
    // رمز واقعی مستقیم داخل دیتابیس ذخیره نمی‌شود.
    // --------------------------------------
    const passwordHash = await bcrypt.hash(password, 12);

    // --------------------------------------
    // ساخت حساب یا ویرایش حساب قبلی
    //
    // اگر برای این پزشک حساب وجود داشته باشد:
    // نام کاربری و رمز تغییر می‌کند.
    //
    // اگر حساب نداشته باشد:
    // حساب جدید با نقش DOCTOR ساخته می‌شود.
    // --------------------------------------
    await prisma.user.upsert({
      where: {
        doctorId,
      },

      update: {
        username,
        passwordHash,
        role: "DOCTOR",
      },

      create: {
        username,
        passwordHash,
        role: "DOCTOR",
        doctorId,
      },
    });

    // --------------------------------------
    // تازه‌سازی بخش‌های مرتبط
    // --------------------------------------
    revalidatePath(`/doctors/${doctorId}`);
    revalidatePath(`/doctors/${doctorId}/account`);
    revalidatePath("/doctors");

    // بازگشت با پیام موفقیت
    redirect(
      buildAccountUrl(doctorId, "saved")
    );
  }

  // پیام‌های قابل نمایش
  const messages = {
    saved: {
      type: "success",
      text: "حساب ورود پزشک با موفقیت ذخیره شد.",
    },

    "invalid-username": {
      type: "error",
      text: "نام کاربری باید حداقل ۳ کاراکتر باشد و فقط شامل حروف انگلیسی کوچک، عدد، نقطه، خط تیره یا زیرخط باشد.",
    },

    "invalid-password": {
      type: "error",
      text: "رمز عبور باید بین ۶ تا ۷۲ کاراکتر باشد.",
    },

    "username-taken": {
      type: "error",
      text: "این نام کاربری قبلاً برای حساب دیگری ثبت شده است.",
    },
  };

  const currentMessage = messages[message];

  return (
    <main
      className="min-h-screen bg-slate-100 p-4 sm:p-6 lg:p-8"
      dir="rtl"
    >
      {/* ======================================
          هدر صفحه
      ====================================== */}
      <header className="relative mb-7 overflow-hidden rounded-[28px] bg-gradient-to-l from-violet-700 via-indigo-600 to-blue-600 p-6 text-white shadow-xl shadow-indigo-200 sm:p-8">
        <div className="pointer-events-none absolute -left-20 -top-24 h-72 w-72 rounded-full bg-white/10 blur-2xl" />

        <div className="relative flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-medium text-indigo-50">
              <span className="h-2 w-2 rounded-full bg-cyan-200" />
              مدیریت دسترسی پزشک
            </span>

            <h1 className="mt-5 text-3xl font-extrabold">
              حساب ورود {doctor.name}
            </h1>

            <p className="mt-3 text-sm leading-7 text-indigo-100">
              برای این پزشک نام کاربری و رمز عبور تعیین کن تا بتواند وارد پنل اختصاصی خودش شود.
            </p>
          </div>

          <Link
            href={`/doctors/${doctor.id}`}
            className="inline-flex w-fit items-center justify-center rounded-xl border border-white/25 bg-white/10 px-5 py-3 text-sm font-bold text-white transition hover:bg-white/20"
          >
            بازگشت به پرونده پزشک
          </Link>
        </div>
      </header>

      {/* ======================================
          پیام موفقیت یا خطا
      ====================================== */}
      {currentMessage && (
        <section
          className={`mb-6 flex items-start gap-3 rounded-2xl border p-4 text-sm ${
            currentMessage.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-red-200 bg-red-50 text-red-800"
          }`}
        >
          <span
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-lg ${
              currentMessage.type === "success"
                ? "bg-emerald-100"
                : "bg-red-100"
            }`}
          >
            {currentMessage.type === "success" ? "✓" : "!"}
          </span>

          <p className="pt-1 font-bold leading-7">
            {currentMessage.text}
          </p>
        </section>
      )}

      <section className="grid gap-6 lg:grid-cols-[0.85fr_1.15fr]">
        {/* ======================================
            اطلاعات پزشک و وضعیت حساب
        ====================================== */}
        <article className="rounded-[24px] border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center gap-4">
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-violet-100 text-3xl">
              ⚕
            </div>

            <div className="min-w-0">
              <h2 className="truncate text-xl font-extrabold text-slate-900">
                {doctor.name}
              </h2>

              <p className="mt-1 text-sm font-medium text-violet-700">
                {doctor.specialty}
              </p>
            </div>
          </div>

          <div className="mt-6 grid gap-4">
            <div className="rounded-2xl bg-slate-50 p-4">
              <p className="text-xs text-slate-500">
                شماره تماس پزشک
              </p>

              <p
                className="mt-2 text-sm font-bold text-slate-800"
                dir="ltr"
              >
                {doctor.phone}
              </p>
            </div>

            {doctor.user ? (
              <>
                <div className="rounded-2xl border border-emerald-100 bg-emerald-50 p-4">
                  <p className="text-xs font-bold text-emerald-700">
                    وضعیت حساب
                  </p>

                  <p className="mt-2 text-sm font-extrabold text-emerald-900">
                    حساب ورود فعال است
                  </p>
                </div>

                <div className="rounded-2xl bg-slate-50 p-4">
                  <p className="text-xs text-slate-500">
                    نام کاربری فعلی
                  </p>

                  <p
                    className="mt-2 text-sm font-extrabold text-slate-800"
                    dir="ltr"
                  >
                    {doctor.user.username}
                  </p>
                </div>

                <div className="rounded-2xl bg-slate-50 p-4">
                  <p className="text-xs text-slate-500">
                    آخرین تغییر حساب
                  </p>

                  <p className="mt-2 text-sm font-bold text-slate-800">
                    {formatDate(doctor.user.updatedAt)}
                  </p>
                </div>
              </>
            ) : (
              <div className="rounded-2xl border border-amber-100 bg-amber-50 p-4">
                <p className="text-xs font-bold text-amber-700">
                  وضعیت حساب
                </p>

                <p className="mt-2 text-sm font-extrabold text-amber-900">
                  هنوز برای این پزشک حساب ورود ساخته نشده است.
                </p>
              </div>
            )}
          </div>
        </article>

        {/* ======================================
            فرم ساخت یا تغییر حساب
        ====================================== */}
        <article className="rounded-[24px] border border-slate-200 bg-white p-6 shadow-sm">
          <div>
            <p className="text-sm font-bold text-violet-600">
              اطلاعات ورود پزشک
            </p>

            <h2 className="mt-1 text-2xl font-extrabold text-slate-900">
              {doctor.user
                ? "تغییر نام کاربری یا رمز عبور"
                : "ساخت حساب پنل پزشک"}
            </h2>

            <p className="mt-2 text-sm leading-7 text-slate-500">
              بعد از ذخیره، پزشک با همین اطلاعات از صفحه ورود وارد پنل اختصاصی خود می‌شود.
            </p>
          </div>

          <form action={saveDoctorAccount} className="mt-7 grid gap-5">
            {/* نام کاربری */}
            <div>
              <label
                htmlFor="username"
                className="mb-2 block text-sm font-bold text-slate-700"
              >
                نام کاربری
              </label>

              <input
                id="username"
                name="username"
                type="text"
                dir="ltr"
                autoComplete="username"
                defaultValue={doctor.user?.username || ""}
                placeholder="مثال: doctor.rezaei"
                required
                minLength={3}
                maxLength={50}
                className="w-full rounded-xl border border-slate-300 bg-white p-3 text-left text-sm font-medium text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-violet-500 focus:ring-2 focus:ring-violet-100"
              />

              <p className="mt-2 text-xs leading-6 text-slate-500">
                فقط حروف انگلیسی کوچک، عدد، نقطه، خط تیره و زیرخط مجاز است.
              </p>
            </div>

            {/* رمز عبور */}
            <div>
              <label
                htmlFor="password"
                className="mb-2 block text-sm font-bold text-slate-700"
              >
                رمز عبور
              </label>

              <input
                id="password"
                name="password"
                type="password"
                dir="ltr"
                autoComplete="new-password"
                placeholder={
                  doctor.user
                    ? "رمز جدید را وارد کن"
                    : "حداقل ۶ کاراکتر"
                }
                required
                minLength={6}
                maxLength={72}
                className="w-full rounded-xl border border-slate-300 bg-white p-3 text-left text-sm font-medium text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-violet-500 focus:ring-2 focus:ring-violet-100"
              />

              {doctor.user && (
                <p className="mt-2 text-xs leading-6 text-amber-700">
                  با ذخیره این فرم، رمز قبلی پزشک تغییر می‌کند.
                </p>
              )}
            </div>

            {/* هشدار امنیتی */}
            <div className="rounded-2xl border border-blue-100 bg-blue-50 p-4 text-sm leading-7 text-blue-800">
              <p className="font-extrabold">
                نکته امنیتی
              </p>

              <p className="mt-1">
                رمز عبور به شکل هش‌شده در دیتابیس ذخیره می‌شود و رمز واقعی در دیتابیس قابل مشاهده نیست.
              </p>
            </div>

            {/* دکمه ثبت */}
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-violet-600 px-5 py-3.5 text-sm font-bold text-white shadow-lg shadow-violet-200 transition hover:-translate-y-0.5 hover:bg-violet-700"
            >
              <span>{doctor.user ? "↻" : "+"}</span>

              {doctor.user
                ? "ذخیره تغییرات حساب"
                : "ساخت حساب ورود پزشک"}
            </button>
          </form>
        </article>
      </section>
    </main>
  );
}