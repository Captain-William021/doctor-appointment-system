import Link from "next/link";
import { revalidatePath } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { prisma } from "../../../../lib/prisma";

// ======================================
// روزهای هفته برای برنامه کاری پزشک
//
// id همان مقداری است که در دیتابیس ذخیره می‌شود.
// ======================================
const weekDays = [
  { id: 0, title: "شنبه" },
  { id: 1, title: "یکشنبه" },
  { id: 2, title: "دوشنبه" },
  { id: 3, title: "سه‌شنبه" },
  { id: 4, title: "چهارشنبه" },
  { id: 5, title: "پنج‌شنبه" },
  { id: 6, title: "جمعه" },
];

// ======================================
// تبدیل ساعت مانند 09:30 به تعداد دقیقه
//
// این تابع برای مقایسه ساعت شروع و پایان استفاده می‌شود.
// ======================================
function timeToMinutes(time) {
  const [hour, minute] = time.split(":").map(Number);

  return hour * 60 + minute;
}

// ======================================
// بررسی معتبر بودن قالب ساعت
//
// نمونه معتبر:
// 09:00
// 14:30
// ======================================
function isValidTime(time) {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(time);
}

// ======================================
// تبدیل عدد به رقم فارسی
// ======================================
function formatNumber(number) {
  return new Intl.NumberFormat("fa-IR").format(number);
}

// ======================================
// صفحه تعریف برنامه کاری پزشک
// ======================================
export default async function DoctorSchedulePage({
  params,
  searchParams,
}) {
  // در نسخه‌های جدید Next.js، params و searchParams ممکن است Promise باشند.
  const { id } = await params;
  const query = await searchParams;

  // تبدیل شناسه پزشک از آدرس به عدد
  const doctorId = Number(id);

  // دریافت پیام احتمالی از آدرس صفحه
  const message = String(query?.message || "").trim();
  const error = String(query?.error || "").trim();

  // بررسی معتبر بودن شناسه پزشک
  if (!Number.isInteger(doctorId) || doctorId <= 0) {
    notFound();
  }

  // دریافت پزشک و برنامه کاری فعلی او
  const doctor = await prisma.doctor.findUnique({
    where: {
      id: doctorId,
    },

    include: {
      availabilities: {
        orderBy: {
          dayOfWeek: "asc",
        },
      },
    },
  });

  // اگر پزشک وجود نداشت
  if (!doctor) {
    notFound();
  }

  // ======================================
  // ساخت Map برای دسترسی سریع به برنامه هر روز
  //
  // مثال:
  // availabilityMap.get(0)
  // برنامه کاری شنبه را برمی‌گرداند.
  // ======================================
  const availabilityMap = new Map(
    doctor.availabilities.map((availability) => [
      availability.dayOfWeek,
      availability,
    ])
  );

  // تعداد روزهای فعال فعلی
  const activeWorkDays = doctor.availabilities.filter(
    (availability) => availability.isActive
  );

  // ======================================
  // پیام‌های خطا
  // ======================================
  const errorMessages = {
    "invalid-time":
      "ساعت شروع و پایان یکی از روزها معتبر نیست.",

    "invalid-range":
      "ساعت پایان باید بعد از ساعت شروع باشد.",

    "invalid-slot":
      "مدت هر نوبت معتبر نیست.",
  };

  // ======================================
  // ذخیره برنامه کاری پزشک
  // ======================================
  async function saveSchedule(formData) {
    "use server";

    // --------------------------------------
    // برنامه هفتگی را از اطلاعات فرم می‌سازیم.
    // --------------------------------------
    const schedules = weekDays.map((day) => {
      // چون checkbox هنگام غیرفعال بودن ارسال نمی‌شود،
      // وجود داشتن آن یعنی روز فعال است.
      const isActive = formData.get(`enabled_${day.id}`) === "on";

      // ساعت شروع همان روز
      const startTime = String(
        formData.get(`startTime_${day.id}`) || ""
      ).trim();

      // ساعت پایان همان روز
      const endTime = String(
        formData.get(`endTime_${day.id}`) || ""
      ).trim();

      // مدت هر نوبت
      const slotMinutes = Number(
        formData.get(`slotMinutes_${day.id}`)
      );

      return {
        dayOfWeek: day.id,
        isActive,
        startTime,
        endTime,
        slotMinutes,
      };
    });

    // --------------------------------------
    // بررسی داده‌های روزهای فعال
    // --------------------------------------
    for (const schedule of schedules) {
      // روزهای غیرفعال نیاز به بررسی ساعت ندارند.
      if (!schedule.isActive) {
        continue;
      }

      // بررسی قالب ساعت‌ها
      if (
        !isValidTime(schedule.startTime) ||
        !isValidTime(schedule.endTime)
      ) {
        redirect(
          `/doctors/${doctorId}/schedule?error=invalid-time`
        );
      }

      // ساعت پایان باید بعد از ساعت شروع باشد.
      if (
        timeToMinutes(schedule.endTime) <=
        timeToMinutes(schedule.startTime)
      ) {
        redirect(
          `/doctors/${doctorId}/schedule?error=invalid-range`
        );
      }

      // مدت زمان هر نوبت فقط باید یکی از مقدارهای مشخص باشد.
      const allowedSlotMinutes = [10, 15, 20, 30, 45, 60];

      if (!allowedSlotMinutes.includes(schedule.slotMinutes)) {
        redirect(
          `/doctors/${doctorId}/schedule?error=invalid-slot`
        );
      }
    }

    // --------------------------------------
    // ذخیره همه روزها در یک Transaction
    //
    // برای هر روز:
    // اگر قبلاً برنامه وجود دارد، ویرایش می‌شود.
    // اگر وجود ندارد، یک برنامه جدید ساخته می‌شود.
    // --------------------------------------
    await prisma.$transaction(
      schedules.map((schedule) =>
        prisma.doctorAvailability.upsert({
          where: {
            doctorId_dayOfWeek: {
              doctorId,
              dayOfWeek: schedule.dayOfWeek,
            },
          },

          update: {
            isActive: schedule.isActive,
            startTime: schedule.startTime,
            endTime: schedule.endTime,
            slotMinutes: schedule.slotMinutes,
          },

          create: {
            doctorId,
            dayOfWeek: schedule.dayOfWeek,
            isActive: schedule.isActive,
            startTime: schedule.startTime,
            endTime: schedule.endTime,
            slotMinutes: schedule.slotMinutes,
          },
        })
      )
    );

    // --------------------------------------
    // تازه‌سازی صفحه‌های وابسته
    // --------------------------------------
    revalidatePath(`/doctors/${doctorId}/schedule`);
    revalidatePath(`/doctors/${doctorId}`);
    revalidatePath("/doctors");
    revalidatePath("/appointments");
    revalidatePath("/appointments/new");
    revalidatePath("/calendar");
    revalidatePath("/reports");

    // نمایش پیام موفقیت
    redirect(`/doctors/${doctorId}/schedule?message=saved`);
  }

  return (
    <main
      className="min-h-screen bg-slate-100 p-4 sm:p-6 lg:p-8"
      dir="rtl"
    >
      {/* ======================================
          هدر اصلی صفحه
      ====================================== */}
      <header className="relative mb-7 overflow-hidden rounded-[28px] bg-gradient-to-l from-indigo-800 via-blue-700 to-cyan-600 p-6 text-white shadow-xl shadow-indigo-200 sm:p-8 lg:p-10">
        {/* المان‌های تزئینی پس‌زمینه */}
        <div className="pointer-events-none absolute -top-24 -left-20 h-72 w-72 rounded-full bg-white/10 blur-2xl" />

        <div className="pointer-events-none absolute -bottom-32 right-1/3 h-80 w-80 rounded-full bg-cyan-200/20 blur-3xl" />

        <div className="pointer-events-none absolute left-14 top-10 hidden h-20 w-20 rotate-12 rounded-3xl border border-white/20 bg-white/10 lg:block" />

        <div className="relative flex flex-col gap-7 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <div className="flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-medium text-indigo-50 backdrop-blur-sm">
                <span className="h-2 w-2 rounded-full bg-emerald-300" />
                مدیریت ساعات ویزیت
              </span>

              <span className="rounded-full bg-white/15 px-3 py-1.5 text-xs font-medium text-indigo-50">
                {formatNumber(activeWorkDays.length)} روز کاری فعال
              </span>
            </div>

            <div className="mt-5 flex items-center gap-4">
              <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-3xl border border-white/20 bg-white/10 text-3xl shadow-lg shadow-indigo-950/20">
                👨‍⚕️
              </div>

              <div>
                <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
                  برنامه کاری {doctor.name}
                </h1>

                <p className="mt-2 text-sm font-medium text-cyan-100 sm:text-base">
                  {doctor.specialty}
                </p>
              </div>
            </div>

            <p className="mt-5 max-w-xl text-sm leading-7 text-indigo-50 sm:text-base">
              روزهای حضور، ساعت شروع و پایان ویزیت و فاصله زمانی هر
              نوبت را مشخص کن. این برنامه مستقیماً روی ساعت‌های آزاد
              هنگام ثبت نوبت اثر می‌گذارد.
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            <Link
              href={`/doctors/${doctor.id}`}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-bold text-indigo-700 shadow-lg shadow-indigo-950/20 transition hover:-translate-y-0.5 hover:bg-indigo-50"
            >
              <span>👤</span>
              پرونده پزشک
            </Link>

            <Link
              href="/doctors"
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/25 bg-white/10 px-5 py-3 text-sm font-bold text-white backdrop-blur-sm transition hover:-translate-y-0.5 hover:bg-white/20"
            >
              <span>→</span>
              بازگشت به پزشکان
            </Link>
          </div>
        </div>
      </header>

      {/* ======================================
          پیام موفقیت
      ====================================== */}
      {message === "saved" && (
        <section className="mb-6 flex items-start gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-lg">
            ✓
          </span>

          <div>
            <h2 className="font-extrabold">
              برنامه کاری ذخیره شد
            </h2>

            <p className="mt-1 leading-7">
              ساعت‌های کاری پزشک با موفقیت به‌روزرسانی شدند.
            </p>
          </div>
        </section>
      )}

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
              ذخیره برنامه انجام نشد
            </h2>

            <p className="mt-1 leading-7">
              {errorMessages[error]}
            </p>
          </div>
        </section>
      )}

      {/* ======================================
          خلاصه وضعیت فعلی برنامه کاری
      ====================================== */}
      <section className="mb-7 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <article className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-l from-slate-600 to-slate-400" />

          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-slate-500">
                روزهای فعال
              </p>

              <p className="mt-3 text-4xl font-extrabold text-slate-800">
                {formatNumber(activeWorkDays.length)}
              </p>
            </div>

            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-100 text-xl">
              📅
            </div>
          </div>

          <p className="mt-4 text-xs text-slate-500">
            تعداد روزهای فعال برای ویزیت در هفته.
          </p>
        </article>

        <article className="relative overflow-hidden rounded-2xl border border-blue-100 bg-white p-5 shadow-sm">
          <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-l from-blue-600 to-cyan-400" />

          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-slate-500">
                روزهای تعطیل
              </p>

              <p className="mt-3 text-4xl font-extrabold text-blue-600">
                {formatNumber(weekDays.length - activeWorkDays.length)}
              </p>
            </div>

            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-blue-100 text-xl">
              ☁️
            </div>
          </div>

          <p className="mt-4 text-xs text-slate-500">
            روزهایی که برای پزشک نوبت جدید ساخته نمی‌شود.
          </p>
        </article>

        <article className="relative overflow-hidden rounded-2xl border border-emerald-100 bg-white p-5 shadow-sm">
          <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-l from-emerald-600 to-teal-400" />

          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-slate-500">
                برنامه ثبت‌شده
              </p>

              <p className="mt-3 text-4xl font-extrabold text-emerald-600">
                {formatNumber(doctor.availabilities.length)}
              </p>
            </div>

            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-100 text-xl">
              ✓
            </div>
          </div>

          <p className="mt-4 text-xs text-slate-500">
            تعداد روزهایی که تنظیمات آن‌ها در دیتابیس ثبت شده است.
          </p>
        </article>

        <article className="relative overflow-hidden rounded-2xl border border-violet-100 bg-white p-5 shadow-sm">
          <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-l from-violet-600 to-fuchsia-400" />

          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-slate-500">
                تنظیم نوبت‌دهی
              </p>

              <p className="mt-3 text-xl font-extrabold text-violet-600">
                هوشمند
              </p>
            </div>

            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-violet-100 text-xl">
              ⚙️
            </div>
          </div>

          <p className="mt-4 text-xs text-slate-500">
            ساعت‌های آزاد بر اساس همین تنظیمات ساخته می‌شوند.
          </p>
        </article>
      </section>

      {/* ======================================
          فرم برنامه کاری
      ====================================== */}
      <form
        action={saveSchedule}
        className="overflow-hidden rounded-[26px] border border-slate-200 bg-white shadow-sm"
      >
        {/* عنوان فرم */}
        <div className="border-b border-slate-100 bg-gradient-to-l from-slate-50 to-white p-5 sm:p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-indigo-100 text-xl">
                ◷
              </div>

              <div>
                <p className="text-sm font-bold text-indigo-600">
                  تنظیم برنامه هفتگی
                </p>

                <h2 className="mt-1 text-xl font-extrabold text-slate-900">
                  روزها و ساعت‌های ویزیت
                </h2>

                <p className="mt-1 max-w-2xl text-sm leading-7 text-slate-500">
                  روزهای فعال را انتخاب کن؛ سپس ساعت شروع، پایان ویزیت
                  و مدت هر نوبت را برای هر روز مشخص کن.
                </p>
              </div>
            </div>

            <span className="w-fit rounded-full bg-indigo-100 px-3 py-1.5 text-xs font-bold text-indigo-700">
              {formatNumber(activeWorkDays.length)} روز فعال فعلی
            </span>
          </div>
        </div>

        <div className="p-5 sm:p-6">
          {/* توضیح راهنما */}
          <div className="mb-6 rounded-2xl border border-blue-100 bg-blue-50 p-4">
            <div className="flex items-start gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-100 text-lg">
                i
              </span>

              <div>
                <p className="text-sm font-extrabold text-blue-800">
                  نکته مهم درباره ساعت‌های آزاد
                </p>

                <p className="mt-1 text-sm leading-7 text-blue-700">
                  فقط روزهایی که فعال هستند در فرم ثبت نوبت نمایش داده می‌شوند.
                  برای مثال، اگر ساعت کاری شنبه از ۰۹:۰۰ تا ۱۴:۰۰ و هر نوبت
                  ۲۰ دقیقه باشد، ساعت‌های قابل رزرو به‌صورت خودکار تولید می‌شوند.
                </p>
              </div>
            </div>
          </div>

          {/* عنوان ستون‌ها در دسکتاپ */}
          <div className="mb-3 hidden grid-cols-[1.2fr_1fr_1fr_1fr] gap-4 px-4 text-sm font-bold text-slate-500 md:grid">
            <span>روز کاری و وضعیت</span>
            <span>شروع ویزیت</span>
            <span>پایان ویزیت</span>
            <span>مدت هر نوبت</span>
          </div>

          {/* ردیف هر روز هفته */}
          <div className="grid gap-4">
            {weekDays.map((day) => {
              // اطلاعات قبلی این روز از دیتابیس
              const availability = availabilityMap.get(day.id);

              // مقادیر پیش‌فرض فرم
              const defaultStartTime =
                availability?.startTime || "09:00";

              const defaultEndTime =
                availability?.endTime || "14:00";

              const defaultSlotMinutes =
                availability?.slotMinutes || 20;

              const defaultIsActive =
                availability?.isActive || false;

              return (
                <article
                  key={day.id}
                  className={`relative overflow-hidden rounded-2xl border p-4 transition sm:p-5 ${
                    defaultIsActive
                      ? "border-indigo-100 bg-indigo-50/40"
                      : "border-slate-200 bg-slate-50"
                  }`}
                >
                  {defaultIsActive && (
                    <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-l from-indigo-600 to-cyan-400" />
                  )}

                  <div className="grid gap-4 md:grid-cols-[1.2fr_1fr_1fr_1fr] md:items-center">
                    {/* فعال یا غیرفعال بودن روز */}
                    <div>
                      <label className="flex cursor-pointer items-center gap-3 text-slate-800">
                        <input
                          type="checkbox"
                          name={`enabled_${day.id}`}
                          defaultChecked={defaultIsActive}
                          className="h-5 w-5 rounded accent-indigo-600"
                        />

                        <span>
                          <span className="block font-extrabold">
                            {day.title}
                          </span>

                          <span
                            className={`mt-1 inline-flex rounded-full px-2.5 py-1 text-xs font-bold ${
                              defaultIsActive
                                ? "bg-emerald-100 text-emerald-700"
                                : "bg-slate-200 text-slate-500"
                            }`}
                          >
                            {defaultIsActive
                              ? "فعال برای ویزیت"
                              : "تعطیل"}
                          </span>
                        </span>
                      </label>
                    </div>

                    {/* ساعت شروع */}
                    <div>
                      <label className="mb-2 block text-xs font-bold text-slate-500 md:hidden">
                        شروع ویزیت
                      </label>

                      <input
                        type="time"
                        name={`startTime_${day.id}`}
                        defaultValue={defaultStartTime}
                        className="w-full rounded-xl border border-slate-300 bg-white p-3 text-sm font-bold text-slate-800 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                      />
                    </div>

                    {/* ساعت پایان */}
                    <div>
                      <label className="mb-2 block text-xs font-bold text-slate-500 md:hidden">
                        پایان ویزیت
                      </label>

                      <input
                        type="time"
                        name={`endTime_${day.id}`}
                        defaultValue={defaultEndTime}
                        className="w-full rounded-xl border border-slate-300 bg-white p-3 text-sm font-bold text-slate-800 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                      />
                    </div>

                    {/* مدت هر نوبت */}
                    <div>
                      <label className="mb-2 block text-xs font-bold text-slate-500 md:hidden">
                        مدت هر نوبت
                      </label>

                      <select
                        name={`slotMinutes_${day.id}`}
                        defaultValue={defaultSlotMinutes}
                        className="w-full rounded-xl border border-slate-300 bg-white p-3 text-sm font-bold text-slate-800 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                      >
                        <option value="10">۱۰ دقیقه</option>
                        <option value="15">۱۵ دقیقه</option>
                        <option value="20">۲۰ دقیقه</option>
                        <option value="30">۳۰ دقیقه</option>
                        <option value="45">۴۵ دقیقه</option>
                        <option value="60">۶۰ دقیقه</option>
                      </select>
                    </div>
                  </div>

                  {/* خلاصه هر روز در موبایل */}
                  <div className="mt-4 border-t border-slate-200/70 pt-3 text-xs text-slate-500 md:hidden">
                    ساعت پیش‌فرض:
                    <span className="mr-1 font-bold text-slate-700">
                      {defaultStartTime} تا {defaultEndTime}
                    </span>
                    <span className="mx-1">—</span>
                    هر نوبت{" "}
                    <span className="font-bold text-slate-700">
                      {formatNumber(defaultSlotMinutes)} دقیقه
                    </span>
                  </div>
                </article>
              );
            })}
          </div>
        </div>

        {/* بخش ذخیره */}
        <div className="flex flex-col gap-4 border-t border-slate-100 bg-slate-50 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <div>
            <p className="text-sm font-extrabold text-slate-800">
              آماده ذخیره برنامه کاری هستی؟
            </p>

            <p className="mt-1 text-sm text-slate-500">
              پس از ذخیره، ساعت‌های آزاد فرم ثبت نوبت بر اساس تنظیمات جدید به‌روزرسانی می‌شوند.
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            <Link
              href={`/doctors/${doctor.id}`}
              className="inline-flex items-center justify-center rounded-xl bg-white px-5 py-3 text-sm font-bold text-slate-700 shadow-sm transition hover:bg-slate-100"
            >
              انصراف
            </Link>

            <button
              type="submit"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-6 py-3 text-sm font-bold text-white shadow-lg shadow-indigo-200 transition hover:-translate-y-0.5 hover:bg-indigo-700"
            >
              <span>✓</span>
              ذخیره برنامه کاری
            </button>
          </div>
        </div>
      </form>

      {/* ======================================
          بازگشت به پرونده پزشک
      ====================================== */}
      <div className="mt-8">
        <Link
          href={`/doctors/${doctor.id}`}
          className="inline-flex items-center gap-2 text-sm font-bold text-slate-600 transition hover:text-indigo-700"
        >
          <span>→</span>
          بازگشت به پرونده {doctor.name}
        </Link>
      </div>
    </main>
  );
}