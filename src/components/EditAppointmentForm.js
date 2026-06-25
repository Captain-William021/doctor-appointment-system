"use client";

import Link from "next/link";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

// ======================================
// وضعیت‌های مجاز نوبت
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
// رنگ ظاهری وضعیت نوبت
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
// فرم هوشمند ویرایش نوبت
//
// امکانات:
// - نمایش اطلاعات فعلی نوبت
// - امکان تغییر پزشک، بیمار، تاریخ و وضعیت
// - دریافت ساعت‌های آزاد پزشک
// - نگه‌داشتن ساعت فعلی در اولین ورود به صفحه
// - جلوگیری از ذخیره اطلاعات ناقص
// ======================================
export default function EditAppointmentForm({
  doctors,
  patients,
  appointment,
  updateAppointment,
  errorMessage,
}) {
  // ======================================
  // اطلاعات اولیه نوبت
  // ======================================
  const initialDoctorId = String(appointment.doctorId);
  const initialPatientId = String(appointment.patientId);
  const initialAppointmentDay = appointment.appointmentDay;
  const initialAppointmentTime = appointment.appointmentTime;

  // ======================================
  // وضعیت‌های فرم
  // ======================================
  const [doctorId, setDoctorId] = useState(initialDoctorId);

  const [patientId, setPatientId] = useState(
    initialPatientId
  );

  const [appointmentDay, setAppointmentDay] = useState(
    initialAppointmentDay
  );

  const [selectedTime, setSelectedTime] = useState(
    initialAppointmentTime
  );

  const [status, setStatus] = useState(appointment.status);

  // لیست ساعت‌های آزاد پزشک
  const [slots, setSlots] = useState([]);

  // برنامه کاری پزشک در روز انتخاب‌شده
  const [schedule, setSchedule] = useState(null);

  // پیام احتمالی API
  const [slotMessage, setSlotMessage] = useState("");

  // وضعیت دریافت ساعت‌ها:
  //
  // idle    = پزشک یا تاریخ کامل نیست
  // loading = در حال دریافت ساعت‌ها
  // ready   = ساعت‌ها با موفقیت دریافت شده‌اند
  // error   = خطا در دریافت اطلاعات
  const [slotStatus, setSlotStatus] = useState("loading");

  // ======================================
  // پزشک و بیمار انتخاب‌شده
  //
  // برای نمایش در بخش خلاصه تغییرات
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
  // نگهداری انتخاب قبلی پزشک و تاریخ
  //
  // در اولین بار ورود به صفحه، ساعت فعلی باقی می‌ماند.
  // اما هنگام تغییر پزشک یا تاریخ، ساعت قبلی پاک می‌شود.
  // ======================================
  const previousSelectionRef = useRef(
    `${initialDoctorId}-${initialAppointmentDay}`
  );

  // ======================================
  // دریافت ساعت‌های آزاد با تغییر پزشک یا تاریخ
  // ======================================
  useEffect(() => {
    const currentSelection = `${doctorId}-${appointmentDay}`;

    // اگر پزشک یا تاریخ تغییر کرده باشد،
    // ساعت انتخاب‌شده قبلی دیگر معتبر نیست.
    if (
      previousSelectionRef.current !== currentSelection
    ) {
      setSelectedTime("");
      previousSelectionRef.current = currentSelection;
    }

    // پاک‌سازی اطلاعات قبلی
    setSlots([]);
    setSchedule(null);
    setSlotMessage("");

    // بدون پزشک یا تاریخ، درخواست API ارسال نمی‌شود.
    if (!doctorId || !appointmentDay) {
      setSlotStatus("idle");
      return;
    }

    // لغو درخواست قبلی هنگام تغییر سریع انتخاب‌ها
    const controller = new AbortController();

    async function loadAvailableSlots() {
      try {
        setSlotStatus("loading");

        const query = new URLSearchParams({
          doctorId,
          date: appointmentDay,

          // نوبت فعلی از لیست رزروها کنار گذاشته می‌شود
          // تا ساعت فعلی‌اش در فرم قابل انتخاب بماند.
          excludeAppointmentId: String(appointment.id),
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

        // ذخیره ساعت‌ها و برنامه کاری
        setSlots(data.slots || []);
        setSchedule(data.schedule || null);
        setSlotMessage(data.message || "");

        setSlotStatus("ready");
      } catch (error) {
        // لغو درخواست در اثر تغییر سریع انتخاب‌ها،
        // خطای واقعی محسوب نمی‌شود.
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
  }, [doctorId, appointmentDay, appointment.id]);

  // ======================================
  // شرایط فعال بودن دکمه ذخیره
  // ======================================
  const canSubmit =
    doctorId &&
    patientId &&
    appointmentDay &&
    selectedTime &&
    appointmentStatuses.includes(status) &&
    slotStatus === "ready" &&
    slots.includes(selectedTime);

  // متن دکمه ذخیره
  const submitButtonText = canSubmit
    ? "ذخیره تغییرات"
    : "اطلاعات نوبت را کامل کن";

  return (
    <main
      className="min-h-screen bg-slate-100 p-4 sm:p-6 lg:p-8"
      dir="rtl"
    >
      {/* ======================================
          هدر اصلی صفحه
      ====================================== */}
      <header className="relative mb-7 overflow-hidden rounded-[28px] bg-gradient-to-l from-amber-600 via-orange-500 to-rose-500 p-6 text-white shadow-xl shadow-orange-200 sm:p-8 lg:p-10">
        {/* المان‌های تزئینی پس‌زمینه */}
        <div className="pointer-events-none absolute -top-24 -left-20 h-64 w-64 rounded-full bg-white/10 blur-2xl" />

        <div className="pointer-events-none absolute -bottom-28 right-1/3 h-72 w-72 rounded-full bg-yellow-200/20 blur-3xl" />

        <div className="pointer-events-none absolute left-14 top-10 hidden h-20 w-20 rotate-12 rounded-3xl border border-white/20 bg-white/10 lg:block" />

        <div className="relative flex flex-col gap-7 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <div className="flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-medium text-orange-50 backdrop-blur-sm">
                <span className="h-2 w-2 rounded-full bg-emerald-300" />
                مدیریت نوبت ثبت‌شده
              </span>

              <span
                className={`inline-flex rounded-full border px-3 py-1.5 text-xs font-bold ${getStatusClass(
                  status
                )}`}
              >
                وضعیت فعلی: {status}
              </span>
            </div>

            <h1 className="mt-5 text-3xl font-extrabold tracking-tight sm:text-4xl lg:text-5xl">
              ویرایش نوبت
            </h1>

            <p className="mt-4 max-w-xl text-sm leading-7 text-orange-50 sm:text-base">
              پزشک، بیمار، تاریخ، ساعت، وضعیت و توضیحات نوبت را
              به‌روزرسانی کن. ساعت جدید فقط از میان ساعت‌های آزاد
              پزشک قابل انتخاب است.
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
          پیام خطا از سمت سرور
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
              ذخیره تغییرات انجام نشد
            </h2>

            <p className="mt-1 leading-7">
              {errorMessage}
            </p>
          </div>
        </section>
      )}

      {/* ======================================
          فرم اصلی ویرایش نوبت
      ====================================== */}
      <form
        action={updateAppointment}
        className="mx-auto max-w-6xl"
      >
        {/* شناسه نوبت برای Server Action */}
        <input
          type="hidden"
          name="appointmentId"
          value={appointment.id}
        />

        <div className="grid gap-6 xl:grid-cols-[minmax(0,1.1fr)_minmax(360px,0.9fr)]">
          {/* ======================================
              ستون اصلی اطلاعات نوبت
          ====================================== */}
          <section className="overflow-hidden rounded-[26px] border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-100 bg-gradient-to-l from-slate-50 to-white p-5 sm:p-6">
              <div className="flex items-start gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-amber-100 text-xl">
                  ✎
                </div>

                <div>
                  <p className="text-sm font-bold text-amber-600">
                    اطلاعات نوبت
                  </p>

                  <h2 className="mt-1 text-xl font-extrabold text-slate-900">
                    ویرایش مشخصات مراجعه
                  </h2>

                  <p className="mt-1 text-sm text-slate-500">
                    اطلاعات موردنیاز را تغییر بده و سپس ساعت مناسب را انتخاب کن.
                  </p>
                </div>
              </div>
            </div>

            <div className="p-5 sm:p-6">
              {/* ======================================
                  انتخاب پزشک، بیمار، تاریخ و وضعیت
              ====================================== */}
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
                    className="w-full rounded-xl border border-slate-300 bg-white p-3 text-sm text-slate-800 outline-none transition focus:border-amber-500 focus:ring-2 focus:ring-amber-100"
                  >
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
                    className="w-full rounded-xl border border-slate-300 bg-white p-3 text-sm text-slate-800 outline-none transition focus:border-amber-500 focus:ring-2 focus:ring-amber-100"
                  >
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
                    className="w-full rounded-xl border border-slate-300 bg-white p-3 text-sm text-slate-800 outline-none transition focus:border-amber-500 focus:ring-2 focus:ring-amber-100"
                  />
                </div>

                {/* انتخاب وضعیت */}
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
                    value={status}
                    onChange={(event) =>
                      setStatus(event.target.value)
                    }
                    required
                    className="w-full rounded-xl border border-slate-300 bg-white p-3 text-sm text-slate-800 outline-none transition focus:border-amber-500 focus:ring-2 focus:ring-amber-100"
                  >
                    {appointmentStatuses.map((item) => (
                      <option key={item} value={item}>
                        {item}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* ======================================
                  خلاصه انتخاب‌های کاربر
              ====================================== */}
              <section className="mt-6 rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <div className="flex items-center justify-between gap-3">
                  <p className="text-sm font-extrabold text-slate-800">
                    خلاصه تغییرات نوبت
                  </p>

                  <span
                    className={`rounded-full border px-3 py-1 text-xs font-bold ${getStatusClass(
                      status
                    )}`}
                  >
                    {status}
                  </span>
                </div>

                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  {/* پزشک */}
                  <div className="rounded-xl bg-white p-3">
                    <p className="text-xs text-slate-500">
                      پزشک انتخاب‌شده
                    </p>

                    <p className="mt-1 text-sm font-bold text-slate-800">
                      {selectedDoctor
                        ? selectedDoctor.name
                        : "انتخاب نشده"}
                    </p>

                    {selectedDoctor && (
                      <p className="mt-1 text-xs text-amber-700">
                        {selectedDoctor.specialty}
                      </p>
                    )}
                  </div>

                  {/* بیمار */}
                  <div className="rounded-xl bg-white p-3">
                    <p className="text-xs text-slate-500">
                      بیمار انتخاب‌شده
                    </p>

                    <p className="mt-1 text-sm font-bold text-slate-800">
                      {selectedPatient
                        ? selectedPatient.name
                        : "انتخاب نشده"}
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

                  {/* تاریخ */}
                  <div className="rounded-xl bg-white p-3">
                    <p className="text-xs text-slate-500">
                      تاریخ مراجعه
                    </p>

                    <p
                      className="mt-1 text-sm font-bold text-slate-800"
                      dir="ltr"
                    >
                      {appointmentDay || "انتخاب نشده"}
                    </p>
                  </div>

                  {/* ساعت */}
                  <div className="rounded-xl bg-white p-3">
                    <p className="text-xs text-slate-500">
                      ساعت انتخاب‌شده
                    </p>

                    <p className="mt-1 text-sm font-bold text-amber-700">
                      {selectedTime || "انتخاب نشده"}
                    </p>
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

              {/* ======================================
                  توضیحات نوبت
              ====================================== */}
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
                  defaultValue={appointment.notes || ""}
                  placeholder="مثلاً: ویزیت اولیه، پیگیری درمان یا مشاوره"
                  className="w-full resize-y rounded-xl border border-slate-300 bg-white p-3 text-sm leading-7 text-slate-800 outline-none transition focus:border-amber-500 focus:ring-2 focus:ring-amber-100"
                />
              </div>
            </div>
          </section>

          {/* ======================================
              ستون ساعت‌های آزاد
          ====================================== */}
          <aside className="overflow-hidden rounded-[26px] border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-100 bg-gradient-to-l from-amber-50 to-white p-5 sm:p-6">
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-start gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-orange-100 text-xl">
                    ⏱️
                  </div>

                  <div>
                    <p className="text-sm font-bold text-orange-600">
                      انتخاب ساعت
                    </p>

                    <h2 className="mt-1 text-xl font-extrabold text-slate-900">
                      ساعت‌های قابل رزرو
                    </h2>

                    <p className="mt-1 text-sm text-slate-500">
                      ساعت مناسب را از برنامه کاری پزشک انتخاب کن.
                    </p>
                  </div>
                </div>

                {schedule && (
                  <span className="shrink-0 rounded-full bg-orange-100 px-3 py-1.5 text-xs font-bold text-orange-700">
                    {formatNumber(slots.length)} ساعت
                  </span>
                )}
              </div>

              {/* برنامه کاری روز */}
              {schedule && (
                <div className="mt-5 rounded-xl border border-orange-100 bg-white p-3">
                  <p className="text-sm font-bold text-orange-800">
                    برنامه کاری پزشک
                  </p>

                  <p
                    className="mt-1 text-xs leading-6 text-slate-600"
                    dir="rtl"
                  >
                    از{" "}
                    <span dir="ltr">
                      {schedule.startTime}
                    </span>{" "}
                    تا{" "}
                    <span dir="ltr">
                      {schedule.endTime}
                    </span>
                    {" — "}
                    فاصله هر نوبت:{" "}
                    {formatNumber(schedule.slotMinutes)} دقیقه
                  </p>
                </div>
              )}
            </div>

            <div className="p-5 sm:p-6">
              {/* هنوز انتخاب اولیه کامل نیست */}
              {slotStatus === "idle" && (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center">
                  <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-white text-2xl shadow-sm">
                    🗓️
                  </div>

                  <h3 className="mt-4 text-base font-extrabold text-slate-800">
                    پزشک و تاریخ را انتخاب کن
                  </h3>

                  <p className="mt-2 text-sm leading-7 text-slate-500">
                    پس از انتخاب پزشک و تاریخ، ساعت‌های قابل رزرو اینجا نمایش داده می‌شوند.
                  </p>
                </div>
              )}

              {/* در حال دریافت ساعت‌ها */}
              {slotStatus === "loading" && (
                <div className="rounded-2xl border border-orange-100 bg-orange-50 p-6 text-center">
                  <div className="mx-auto flex h-12 w-12 animate-spin rounded-full border-4 border-orange-100 border-t-orange-500" />

                  <p className="mt-4 text-sm font-bold text-orange-700">
                    در حال بررسی ساعت‌های آزاد پزشک...
                  </p>
                </div>
              )}

              {/* خطا یا نبود ساعت آزاد */}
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

              {/* ساعت‌های آزاد */}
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
                              ? "border-orange-600 bg-orange-500 text-white shadow-lg shadow-orange-200"
                              : "border-slate-200 bg-white text-slate-700 hover:-translate-y-0.5 hover:border-orange-300 hover:bg-orange-50"
                          }`}
                        >
                          {slot}
                        </button>
                      );
                    })}
                  </div>

                  {/* ساعت انتخاب‌شده */}
                  {selectedTime && (
                    <div className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
                      <p className="font-extrabold">
                        ساعت {selectedTime} انتخاب شد.
                      </p>

                      <p className="mt-1 text-xs leading-6">
                        با زدن دکمه ذخیره، تغییرات نوبت در سامانه ثبت می‌شود.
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
              تغییرات نوبت آماده ذخیره است؟
            </p>

            <p className="mt-1 text-sm text-slate-500">
              پس از ذخیره، اطلاعات جدید در فهرست نوبت‌ها، تقویم و پرونده پزشک و بیمار دیده می‌شود.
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
                  ? "bg-orange-500 text-white shadow-lg shadow-orange-200 hover:-translate-y-0.5 hover:bg-orange-600"
                  : "cursor-not-allowed bg-slate-200 text-slate-500"
              }`}
            >
              <span>✓</span>
              {submitButtonText}
            </button>
          </div>
        </section>
      </form>
    </main>
  );
}