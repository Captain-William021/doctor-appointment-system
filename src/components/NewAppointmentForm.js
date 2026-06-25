"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

// ======================================
// تبدیل عدد به رقم فارسی
// ======================================
function formatNumber(number) {
  return new Intl.NumberFormat("fa-IR").format(number);
}

// ======================================
// فرم هوشمند ثبت نوبت
//
// پزشک و تاریخ انتخاب می‌شوند.
// سپس ساعت‌های آزاد از API دریافت می‌شوند.
// ======================================
export default function NewAppointmentForm({
  doctors,
  patients,
  createAppointment,
  errorMessage,
}) {
  // شناسه پزشک انتخاب‌شده
  const [doctorId, setDoctorId] = useState("");

  // شناسه بیمار انتخاب‌شده
  const [patientId, setPatientId] = useState("");

  // تاریخ انتخاب‌شده
  const [appointmentDay, setAppointmentDay] = useState("");

  // ساعت انتخاب‌شده توسط کاربر
  const [selectedTime, setSelectedTime] = useState("");

  // لیست ساعت‌های آزاد
  const [slots, setSlots] = useState([]);

  // اطلاعات برنامه کاری همان روز
  const [schedule, setSchedule] = useState(null);

  // متن راهنما یا خطا
  const [slotMessage, setSlotMessage] = useState("");

  // وضعیت دریافت ساعت‌ها
  //
  // idle    = هنوز پزشک یا تاریخ انتخاب نشده
  // loading = در حال دریافت اطلاعات
  // ready   = ساعت‌ها دریافت شده‌اند
  // error   = خطا در اتصال یا اطلاعات
  const [slotStatus, setSlotStatus] = useState("idle");

  // ======================================
  // اطلاعات پزشک و بیمار انتخاب‌شده
  // برای نمایش در خلاصه نوبت
  // ======================================
  const selectedDoctor = useMemo(
    () =>
      doctors.find(
        (doctor) => String(doctor.id) === doctorId
      ),
    [doctors, doctorId]
  );

  const selectedPatient = useMemo(
    () =>
      patients.find(
        (patient) => String(patient.id) === patientId
      ),
    [patients, patientId]
  );

  // ======================================
  // هر بار پزشک یا تاریخ تغییر کند،
  // ساعت‌های آزاد دوباره از API گرفته می‌شوند.
  // ======================================
  useEffect(() => {
    // با تغییر پزشک یا تاریخ، ساعت قبلی معتبر نیست.
    setSelectedTime("");
    setSlots([]);
    setSchedule(null);
    setSlotMessage("");

    // تا وقتی پزشک و تاریخ انتخاب نشده‌اند،
    // درخواست API ارسال نمی‌کنیم.
    if (!doctorId || !appointmentDay) {
      setSlotStatus("idle");
      return;
    }

    // برای جلوگیری از پاسخ‌های قدیمی هنگام تغییر سریع انتخاب‌ها
    const controller = new AbortController();

    async function loadAvailableSlots() {
      try {
        setSlotStatus("loading");

        const query = new URLSearchParams({
          doctorId,
          date: appointmentDay,
        });

        const response = await fetch(
          `/api/available-slots?${query.toString()}`,
          {
            cache: "no-store",
            signal: controller.signal,
          }
        );

        const data = await response.json();

        // API خطا برگردانده است.
        if (!response.ok) {
          throw new Error(
            data.message || "دریافت ساعت‌های آزاد ناموفق بود."
          );
        }

        // ذخیره ساعت‌های قابل رزرو
        setSlots(data.slots || []);

        // ذخیره برنامه کاری پزشک
        setSchedule(data.schedule || null);

        // ذخیره پیام احتمالی API
        setSlotMessage(data.message || "");

        setSlotStatus("ready");
      } catch (error) {
        // لغو درخواست هنگام تغییر انتخاب‌ها خطای واقعی نیست.
        if (error.name === "AbortError") {
          return;
        }

        setSlotStatus("error");

        setSlotMessage(
          error.message ||
            "در دریافت ساعت‌های آزاد مشکلی پیش آمد."
        );
      }
    }

    loadAvailableSlots();

    return () => {
      controller.abort();
    };
  }, [doctorId, appointmentDay]);

  // ======================================
  // شرایط فعال شدن دکمه ثبت نوبت
  // ======================================
  const canSubmit =
    doctorId &&
    patientId &&
    appointmentDay &&
    selectedTime &&
    slotStatus === "ready";

  // متن دکمه ثبت براساس وضعیت فرم
  const submitButtonText = canSubmit
    ? "ثبت نوبت"
    : "اطلاعات نوبت را کامل کن";

  return (
    <main
      className="min-h-screen bg-slate-100 p-4 sm:p-6 lg:p-8"
      dir="rtl"
    >
      {/* ======================================
          هدر اصلی صفحه
      ====================================== */}
      <header className="relative mb-7 overflow-hidden rounded-[28px] bg-gradient-to-l from-violet-700 via-indigo-600 to-blue-500 p-6 text-white shadow-xl shadow-indigo-200 sm:p-8 lg:p-10">
        {/* المان‌های تزئینی پس‌زمینه */}
        <div className="pointer-events-none absolute -top-24 -left-20 h-64 w-64 rounded-full bg-white/10 blur-2xl" />

        <div className="pointer-events-none absolute -bottom-28 right-1/3 h-72 w-72 rounded-full bg-cyan-200/20 blur-3xl" />

        <div className="pointer-events-none absolute left-14 top-10 hidden h-20 w-20 rotate-12 rounded-3xl border border-white/20 bg-white/10 lg:block" />

        <div className="relative flex flex-col gap-7 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-medium text-indigo-50 backdrop-blur-sm">
              <span className="h-2 w-2 rounded-full bg-emerald-300" />
              ثبت نوبت برای بیمار
            </span>

            <h1 className="mt-5 text-3xl font-extrabold tracking-tight sm:text-4xl lg:text-5xl">
              نوبت جدید
            </h1>

            <p className="mt-4 max-w-xl text-sm leading-7 text-indigo-50 sm:text-base">
              پزشک، بیمار، تاریخ و ساعت آزاد را انتخاب کن تا نوبت
              به‌صورت دقیق و امن در سامانه ثبت شود.
            </p>
          </div>

          <Link
            href="/appointments"
            className="inline-flex w-fit items-center justify-center gap-2 rounded-xl border border-white/25 bg-white/10 px-5 py-3 text-sm font-bold text-white backdrop-blur-sm transition hover:-translate-y-0.5 hover:bg-white/20"
          >
            <span>←</span>
            بازگشت به نوبت‌ها
          </Link>
        </div>
      </header>

      {/* ======================================
          پیام خطای برگشتی از سرور
      ====================================== */}
      {errorMessage && (
        <section
          className="mb-6 flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800"
          role="alert"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-red-100 text-lg">
            !
          </span>

          <div>
            <h2 className="font-extrabold">
              ثبت نوبت انجام نشد
            </h2>

            <p className="mt-1 leading-7">{errorMessage}</p>
          </div>
        </section>
      )}

      {/* ======================================
          بررسی وجود پزشک و بیمار
      ====================================== */}
      {doctors.length === 0 || patients.length === 0 ? (
        <section className="mx-auto max-w-4xl overflow-hidden rounded-[26px] border border-amber-200 bg-white shadow-sm">
          <div className="border-b border-amber-100 bg-amber-50 p-6 sm:p-8">
            <div className="flex items-start gap-4">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-amber-100 text-2xl">
                !
              </div>

              <div>
                <p className="text-sm font-bold text-amber-700">
                  اطلاعات اولیه ناقص است
                </p>

                <h2 className="mt-1 text-2xl font-extrabold text-slate-900">
                  هنوز امکان ثبت نوبت وجود ندارد
                </h2>

                <p className="mt-3 max-w-xl text-sm leading-7 text-slate-600">
                  برای ثبت نوبت باید حداقل یک پزشک و یک بیمار در
                  سامانه ثبت شده باشند.
                </p>
              </div>
            </div>
          </div>

          <div className="grid gap-4 p-6 sm:grid-cols-2 sm:p-8">
            {doctors.length === 0 && (
              <Link
                href="/doctors/new"
                className="group rounded-2xl border border-blue-100 bg-blue-50 p-5 transition hover:-translate-y-1 hover:bg-blue-100"
              >
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-2xl shadow-sm">
                  👨‍⚕️
                </div>

                <h3 className="mt-4 text-lg font-extrabold text-slate-900">
                  ابتدا پزشک ثبت کن
                </h3>

                <p className="mt-2 text-sm leading-7 text-slate-600">
                  برای تعیین برنامه کاری و ثبت نوبت، وجود پزشک ضروری است.
                </p>

                <p className="mt-4 text-sm font-bold text-blue-700">
                  ثبت پزشک <span className="mr-1">←</span>
                </p>
              </Link>
            )}

            {patients.length === 0 && (
              <Link
                href="/patients/new"
                className="group rounded-2xl border border-emerald-100 bg-emerald-50 p-5 transition hover:-translate-y-1 hover:bg-emerald-100"
              >
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-2xl shadow-sm">
                  🧑
                </div>

                <h3 className="mt-4 text-lg font-extrabold text-slate-900">
                  ابتدا بیمار ثبت کن
                </h3>

                <p className="mt-2 text-sm leading-7 text-slate-600">
                  برای ثبت نوبت و تشکیل سابقه مراجعه، وجود بیمار ضروری است.
                </p>

                <p className="mt-4 text-sm font-bold text-emerald-700">
                  ثبت بیمار <span className="mr-1">←</span>
                </p>
              </Link>
            )}
          </div>
        </section>
      ) : (
        <form
          action={createAppointment}
          className="mx-auto max-w-6xl"
        >
          <div className="grid gap-6 xl:grid-cols-[minmax(0,1.1fr)_minmax(360px,0.9fr)]">
            {/* ======================================
                ستون اصلی فرم
            ====================================== */}
            <section className="overflow-hidden rounded-[26px] border border-slate-200 bg-white shadow-sm">
              <div className="border-b border-slate-100 bg-gradient-to-l from-slate-50 to-white p-5 sm:p-6">
                <div className="flex items-start gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-indigo-100 text-xl">
                    📋
                  </div>

                  <div>
                    <p className="text-sm font-bold text-indigo-600">
                      مرحله اول
                    </p>

                    <h2 className="mt-1 text-xl font-extrabold text-slate-900">
                      اطلاعات اصلی نوبت
                    </h2>

                    <p className="mt-1 text-sm text-slate-500">
                      پزشک، بیمار و تاریخ مراجعه را مشخص کن.
                    </p>
                  </div>
                </div>
              </div>

              <div className="p-5 sm:p-6">
                <div className="grid gap-5 md:grid-cols-2">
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
                      value={doctorId}
                      onChange={(event) =>
                        setDoctorId(event.target.value)
                      }
                      required
                      className="w-full rounded-xl border border-slate-300 bg-white p-3 text-sm text-slate-800 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                    >
                      <option value="">پزشک را انتخاب کن</option>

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

                  {/* انتخاب بیمار */}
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
                      value={patientId}
                      onChange={(event) =>
                        setPatientId(event.target.value)
                      }
                      required
                      className="w-full rounded-xl border border-slate-300 bg-white p-3 text-sm text-slate-800 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                    >
                      <option value="">بیمار را انتخاب کن</option>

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

                  {/* انتخاب تاریخ */}
                  <div>
                    <label
                      htmlFor="appointmentDay"
                      className="mb-2 block text-sm font-bold text-slate-700"
                    >
                      تاریخ نوبت
                    </label>

                    <input
                      id="appointmentDay"
                      type="date"
                      value={appointmentDay}
                      onChange={(event) =>
                        setAppointmentDay(event.target.value)
                      }
                      required
                      className="w-full rounded-xl border border-slate-300 bg-white p-3 text-sm text-slate-800 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                    />
                  </div>

                  {/* ساعت انتخاب‌شده */}
                  <div>
                    <label className="mb-2 block text-sm font-bold text-slate-700">
                      ساعت انتخاب‌شده
                    </label>

                    <div
                      className={`flex min-h-[48px] items-center rounded-xl border px-4 text-sm transition ${
                        selectedTime
                          ? "border-indigo-200 bg-indigo-50 text-indigo-700"
                          : "border-slate-200 bg-slate-50 text-slate-400"
                      }`}
                    >
                      {selectedTime ? (
                        <span className="flex items-center gap-2 font-extrabold">
                          <span>⏱️</span>
                          {selectedTime}
                        </span>
                      ) : (
                        "هنوز ساعتی انتخاب نشده است"
                      )}
                    </div>
                  </div>
                </div>

                {/* ======================================
                    خلاصه انتخاب‌های کاربر
                ====================================== */}
                <section className="mt-6 rounded-2xl border border-slate-200 bg-slate-50 p-4">
                  <p className="text-sm font-extrabold text-slate-800">
                    خلاصه نوبت در حال ثبت
                  </p>

                  <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    <div className="rounded-xl bg-white p-3">
                      <p className="text-xs text-slate-500">
                        پزشک انتخاب‌شده
                      </p>

                      <p className="mt-1 text-sm font-bold text-slate-800">
                        {selectedDoctor
                          ? selectedDoctor.name
                          : "هنوز انتخاب نشده"}
                      </p>

                      {selectedDoctor && (
                        <p className="mt-1 text-xs text-indigo-600">
                          {selectedDoctor.specialty}
                        </p>
                      )}
                    </div>

                    <div className="rounded-xl bg-white p-3">
                      <p className="text-xs text-slate-500">
                        بیمار انتخاب‌شده
                      </p>

                      <p className="mt-1 text-sm font-bold text-slate-800">
                        {selectedPatient
                          ? selectedPatient.name
                          : "هنوز انتخاب نشده"}
                      </p>

                      {selectedPatient && (
                        <p
                          className="mt-1 text-xs text-slate-500"
                          dir="ltr"
                        >
                          {selectedPatient.phone}
                        </p>
                      )}
                    </div>
                  </div>
                </section>

                {/* مقدار کامل تاریخ و ساعت برای ارسال به سرور */}
                <input
                  type="hidden"
                  name="appointmentDate"
                  value={
                    appointmentDay && selectedTime
                      ? `${appointmentDay}T${selectedTime}`
                      : ""
                  }
                />

                {/* توضیحات نوبت */}
                <div className="mt-6">
                  <label
                    htmlFor="notes"
                    className="mb-2 block text-sm font-bold text-slate-700"
                  >
                    توضیحات یا علت مراجعه
                    <span className="mr-1 text-xs font-normal text-slate-400">
                      (اختیاری)
                    </span>
                  </label>

                  <textarea
                    id="notes"
                    name="notes"
                    rows="5"
                    maxLength="500"
                    placeholder="مثلاً: ویزیت اولیه، پیگیری درمان یا مشاوره"
                    className="w-full resize-y rounded-xl border border-slate-300 bg-white p-3 text-sm leading-7 text-slate-800 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                  />
                </div>
              </div>
            </section>

            {/* ======================================
                ستون ساعت‌های آزاد
            ====================================== */}
            <aside className="overflow-hidden rounded-[26px] border border-slate-200 bg-white shadow-sm">
              <div className="border-b border-slate-100 bg-gradient-to-l from-indigo-50 to-white p-5 sm:p-6">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-violet-100 text-xl">
                      ⏱️
                    </div>

                    <div>
                      <p className="text-sm font-bold text-violet-600">
                        مرحله دوم
                      </p>

                      <h2 className="mt-1 text-xl font-extrabold text-slate-900">
                        ساعت‌های آزاد
                      </h2>

                      <p className="mt-1 text-sm text-slate-500">
                        یک ساعت مناسب برای مراجعه انتخاب کن.
                      </p>
                    </div>
                  </div>

                  {schedule && (
                    <span className="shrink-0 rounded-full bg-indigo-100 px-3 py-1.5 text-xs font-bold text-indigo-700">
                      {formatNumber(slots.length)} ساعت
                    </span>
                  )}
                </div>

                {/* خلاصه برنامه کاری پزشک */}
                {schedule && (
                  <div className="mt-5 rounded-xl border border-indigo-100 bg-white p-3 text-sm text-indigo-800">
                    <p className="font-bold">
                      برنامه کاری پزشک
                    </p>

                    <p className="mt-1 text-xs leading-6 text-slate-600">
                      از {schedule.startTime} تا {schedule.endTime}
                      {" — "}
                      فاصله هر نوبت: {schedule.slotMinutes} دقیقه
                    </p>
                  </div>
                )}
              </div>

              <div className="p-5 sm:p-6">
                {/* هنوز انتخاب اولیه انجام نشده */}
                {slotStatus === "idle" && (
                  <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center">
                    <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-white text-2xl shadow-sm">
                      🗓️
                    </div>

                    <h3 className="mt-4 text-base font-extrabold text-slate-800">
                      منتظر انتخاب پزشک و تاریخ
                    </h3>

                    <p className="mt-2 text-sm leading-7 text-slate-500">
                      بعد از انتخاب پزشک و تاریخ، ساعت‌های قابل رزرو اینجا نمایش داده می‌شوند.
                    </p>
                  </div>
                )}

                {/* در حال دریافت ساعت‌ها */}
                {slotStatus === "loading" && (
                  <div className="rounded-2xl border border-indigo-100 bg-indigo-50 p-6 text-center">
                    <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border-4 border-indigo-100 border-t-indigo-600 animate-spin" />

                    <p className="mt-4 text-sm font-bold text-indigo-700">
                      در حال بررسی ساعت‌های آزاد پزشک...
                    </p>
                  </div>
                )}

                {/* خطا یا بدون ساعت آزاد */}
                {(slotStatus === "error" ||
                  (slotStatus === "ready" && slotMessage)) && (
                  <div
                    className={`rounded-2xl border p-5 text-sm leading-7 ${
                      slotStatus === "error"
                        ? "border-red-200 bg-red-50 text-red-800"
                        : "border-amber-200 bg-amber-50 text-amber-800"
                    }`}
                  >
                    <p className="font-extrabold">
                      {slotStatus === "error"
                        ? "دریافت ساعت‌ها ناموفق بود"
                        : "ساعت آزادی وجود ندارد"}
                    </p>

                    <p className="mt-1">
                      {slotMessage}
                    </p>
                  </div>
                )}

                {/* نمایش ساعت‌های آزاد */}
                {slotStatus === "ready" && slots.length > 0 && (
                  <>
                    <p className="mb-4 text-sm font-bold text-slate-700">
                      ساعت موردنظر را انتخاب کن:
                    </p>

                    <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 xl:grid-cols-3">
                      {slots.map((slot) => {
                        const active = selectedTime === slot;

                        return (
                          <button
                            key={slot}
                            type="button"
                            onClick={() => setSelectedTime(slot)}
                            className={`rounded-xl border px-3 py-3 text-sm font-extrabold transition ${
                              active
                                ? "border-indigo-700 bg-indigo-600 text-white shadow-lg shadow-indigo-200"
                                : "border-slate-200 bg-white text-slate-700 hover:-translate-y-0.5 hover:border-indigo-300 hover:bg-indigo-50"
                            }`}
                          >
                            {slot}
                          </button>
                        );
                      })}
                    </div>

                    {selectedTime && (
                      <div className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
                        <p className="font-extrabold">
                          ساعت {selectedTime} انتخاب شد.
                        </p>

                        <p className="mt-1 text-xs leading-6">
                          با تکمیل اطلاعات و زدن دکمه ثبت، نوبت در سامانه ذخیره می‌شود.
                        </p>
                      </div>
                    )}
                  </>
                )}
              </div>
            </aside>
          </div>

          {/* ======================================
              دکمه‌های نهایی فرم
          ====================================== */}
          <section className="mt-6 flex flex-col gap-4 rounded-[22px] border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:p-6">
            <div>
              <p className="text-sm font-extrabold text-slate-800">
                آماده ثبت نوبت هستی؟
              </p>

              <p className="mt-1 text-sm text-slate-500">
                پس از ثبت، نوبت در فهرست نوبت‌ها و تقویم روزانه قابل مشاهده خواهد بود.
              </p>
            </div>

            <div className="flex flex-wrap gap-3">
              <Link
                href="/appointments"
                className="inline-flex items-center justify-center rounded-xl bg-slate-100 px-5 py-3 text-sm font-bold text-slate-700 transition hover:bg-slate-200"
              >
                انصراف
              </Link>

              <button
                type="submit"
                disabled={!canSubmit}
                className={`inline-flex items-center justify-center gap-2 rounded-xl px-6 py-3 text-sm font-bold transition ${
                  canSubmit
                    ? "bg-indigo-600 text-white shadow-lg shadow-indigo-200 hover:-translate-y-0.5 hover:bg-indigo-700"
                    : "cursor-not-allowed bg-slate-200 text-slate-500"
                }`}
              >
                <span className="text-lg leading-none">+</span>
                {submitButtonText}
              </button>
            </div>
          </section>
        </form>
      )}
    </main>
  );
}