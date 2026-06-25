import { redirect } from "next/navigation";

import { auth } from "../../../auth";
import { login } from "./actions";

// ======================================
// صفحه ورود به سامانه
// ======================================
export default async function LoginPage({
  searchParams,
}) {
  // در Next.js جدید، searchParams ممکن است Promise باشد.
  const params = await searchParams;

  // بررسی وجود Session فعال
  const session = await auth();

  // اگر کاربر قبلاً وارد شده باشد،
  // دوباره لازم نیست صفحه ورود را ببیند.
  if (session?.user) {
    if (session.user.role === "DOCTOR") {
      redirect("/doctor-panel");
    }

    redirect("/");
  }

  // دریافت نوع خطا از آدرس
  const error = String(params?.error || "").trim();

  // پیام‌های قابل نمایش
  const errorMessages = {
    "missing-fields":
      "نام کاربری و رمز عبور را کامل وارد کن.",

    "invalid-credentials":
      "نام کاربری یا رمز عبور صحیح نیست.",

    "login-failed":
      "ورود به سامانه انجام نشد. دوباره تلاش کن.",
  };

  return (
    <main
      className="relative flex min-h-screen items-center justify-center overflow-hidden bg-slate-100 p-4"
      dir="rtl"
    >
      {/* المان‌های تزئینی پس‌زمینه */}
      <div className="pointer-events-none absolute -right-32 -top-28 h-96 w-96 rounded-full bg-blue-200/60 blur-3xl" />

      <div className="pointer-events-none absolute -bottom-32 -left-24 h-96 w-96 rounded-full bg-cyan-200/60 blur-3xl" />

      <section className="relative w-full max-w-md overflow-hidden rounded-[30px] border border-white/70 bg-white shadow-2xl shadow-slate-300/60">
        {/* بخش بالایی فرم */}
        <div className="relative overflow-hidden bg-gradient-to-l from-blue-700 via-indigo-600 to-cyan-500 p-7 text-white sm:p-8">
          <div className="pointer-events-none absolute -left-12 -top-12 h-36 w-36 rounded-full bg-white/10 blur-2xl" />

          <div className="relative">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-white/20 bg-white/10 text-3xl shadow-lg shadow-indigo-950/20">
              ✚
            </div>

            <p className="mt-5 text-sm font-bold text-cyan-100">
              سامانه مدیریت نوبت‌های مطب
            </p>

            <h1 className="mt-2 text-3xl font-extrabold">
              ورود به سامانه
            </h1>

            <p className="mt-3 text-sm leading-7 text-blue-50">
              برای ورود به پنل مدیریت یا پنل اختصاصی پزشک،
              نام کاربری و رمز عبور خود را وارد کن.
            </p>
          </div>
        </div>

        {/* فرم ورود */}
        <form action={login} className="p-6 sm:p-7">
          {/* پیام خطا */}
          {error && errorMessages[error] && (
            <div className="mb-5 flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-red-100 text-lg">
                !
              </span>

              <p className="pt-1 leading-6">
                {errorMessages[error]}
              </p>
            </div>
          )}

          <div className="grid gap-5">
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
                autoComplete="username"
                placeholder="مثال: admin"
                required
                className="w-full rounded-xl border border-slate-300 bg-white p-3 text-sm font-medium text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
              />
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
                autoComplete="current-password"
                placeholder="رمز عبور خود را وارد کن"
                required
                className="w-full rounded-xl border border-slate-300 bg-white p-3 text-sm font-medium text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
              />
            </div>

            {/* دکمه ورود */}
            <button
              type="submit"
              className="mt-1 inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3.5 text-sm font-bold text-white shadow-lg shadow-indigo-200 transition hover:-translate-y-0.5 hover:bg-indigo-700"
            >
              <span>→</span>
              ورود به سامانه
            </button>
          </div>

          {/* اطلاعات نمونه برای تست */}
          <div className="mt-6 rounded-2xl border border-blue-100 bg-blue-50 p-4">
            <p className="text-xs font-extrabold text-blue-800">
              حساب‌های آزمایشی پروژه
            </p>

            <div className="mt-3 grid gap-2 text-xs leading-6 text-blue-700">
              <p>
                مدیر:
                <span className="mr-1 font-bold" dir="ltr">
                  admin / admin123
                </span>
              </p>

              <p>
                پزشک:
                <span className="mr-1 font-bold" dir="ltr">
                  doctor.ahmadi / doctor123
                </span>
              </p>
            </div>
          </div>
        </form>
      </section>
    </main>
  );
}