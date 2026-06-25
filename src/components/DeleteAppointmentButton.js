"use client";

import { useState } from "react";

// ======================================
// دکمه حذف نوبت همراه با پنجره تأیید نهایی
// ======================================
export default function DeleteAppointmentButton({
  deleteAction,
  appointmentId,
  patientName,
  doctorName,
  className = "",
}) {
  // باز یا بسته بودن پنجره تأیید
  const [isConfirmOpen, setIsConfirmOpen] =
    useState(false);

  // جلوگیری از چندبار کلیک در زمان حذف
  const [isDeleting, setIsDeleting] = useState(false);

  // بستن پنجره تأیید
  function closeConfirmModal() {
    if (!isDeleting) {
      setIsConfirmOpen(false);
    }
  }

  return (
    <>
      {/* دکمه اصلی حذف */}
      <button
        type="button"
        onClick={() => setIsConfirmOpen(true)}
        className={className}
      >
        <span>×</span>
        حذف
      </button>

      {/* پنجره تأیید حذف */}
      {isConfirmOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center p-4 sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-labelledby={`delete-appointment-title-${appointmentId}`}
        >
          {/* پس‌زمینه تیره */}
          <button
            type="button"
            aria-label="بستن پنجره"
            onClick={closeConfirmModal}
            className="absolute inset-0 cursor-default bg-slate-950/60 backdrop-blur-sm"
          />

          {/* پنجره اصلی */}
          <section className="relative w-full max-w-md overflow-hidden rounded-[28px] bg-white shadow-2xl">
            {/* نوار رنگی بالا */}
            <div className="h-1.5 bg-gradient-to-l from-red-600 via-rose-500 to-orange-400" />

            <div className="p-6 sm:p-7">
              <div className="flex items-start gap-4">
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-red-100 text-3xl text-red-600">
                  !
                </div>

                <div>
                  <p className="text-sm font-bold text-red-600">
                    عملیات حساس
                  </p>

                  <h2
                    id={`delete-appointment-title-${appointmentId}`}
                    className="mt-1 text-xl font-extrabold text-slate-900"
                  >
                    حذف نوبت
                  </h2>

                  <p className="mt-3 text-sm leading-7 text-slate-600">
                    آیا از حذف نوبت بیمار{" "}
                    <span className="font-extrabold text-slate-800">
                      {patientName}
                    </span>{" "}
                    با پزشک{" "}
                    <span className="font-extrabold text-slate-800">
                      {doctorName}
                    </span>{" "}
                    مطمئن هستی؟
                  </p>
                </div>
              </div>

              <div className="mt-5 rounded-2xl border border-amber-100 bg-amber-50 p-4 text-sm leading-7 text-amber-800">
                این عملیات قابل بازگشت نیست. فقط نوبت حذف می‌شود و
                اطلاعات پزشک و بیمار در سامانه باقی می‌مانند.
              </div>

              <form
                action={deleteAction}
                onSubmit={() => setIsDeleting(true)}
                className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end"
              >
                <input
                  type="hidden"
                  name="appointmentId"
                  value={appointmentId}
                />

                <button
                  type="button"
                  onClick={closeConfirmModal}
                  disabled={isDeleting}
                  className="inline-flex items-center justify-center rounded-xl bg-slate-100 px-5 py-3 text-sm font-bold text-slate-700 transition hover:bg-slate-200 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  انصراف
                </button>

                <button
                  type="submit"
                  disabled={isDeleting}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-red-600 px-5 py-3 text-sm font-bold text-white shadow-lg shadow-red-200 transition hover:-translate-y-0.5 hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-70"
                >
                  <span>{isDeleting ? "…" : "×"}</span>

                  {isDeleting
                    ? "در حال حذف..."
                    : "حذف نوبت"}
                </button>
              </form>
            </div>
          </section>
        </div>
      )}
    </>
  );
}