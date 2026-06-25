import { Prisma } from "@prisma/client";
import { notFound, redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import EditAppointmentForm from "../../../../components/EditAppointmentForm";
import { prisma } from "../../../../lib/prisma";
import {
  getDateInTehran,
  getTimeInTehran,
  getWeekDayIdFromDate,
  isValidDateInput,
  isValidTimeInput,
  timeToMinutes,
  zonedDateTimeToUtc,
} from "../../../../lib/appointment-utils";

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
// صفحه ویرایش نوبت
// ======================================
export default async function EditAppointmentPage({
  params,
  searchParams,
}) {
  // در نسخه‌های جدید Next.js، params و searchParams
  // ممکن است Promise باشند.
  const { id } = await params;
  const query = await searchParams;

  // تبدیل شناسه نوبت به عدد
  const appointmentId = Number(id);

  // خطای احتمالی برگشتی از Server Action
  const error = String(query?.error || "").trim();

  // بررسی معتبر بودن شناسه
  if (!Number.isInteger(appointmentId) || appointmentId <= 0) {
    notFound();
  }

  // ======================================
  // دریافت نوبت، پزشکان و بیماران به‌صورت هم‌زمان
  // ======================================
  const [appointment, doctors, patients] = await Promise.all([
    prisma.appointment.findUnique({
      where: {
        id: appointmentId,
      },

      include: {
        doctor: {
          select: {
            id: true,
            name: true,
            specialty: true,
          },
        },

        patient: {
          select: {
            id: true,
            name: true,
            phone: true,
          },
        },
      },
    }),

    prisma.doctor.findMany({
      select: {
        id: true,
        name: true,
        specialty: true,
      },

      orderBy: {
        name: "asc",
      },
    }),

    prisma.patient.findMany({
      select: {
        id: true,
        name: true,
        phone: true,
      },

      orderBy: {
        name: "asc",
      },
    }),
  ]);

  // اگر نوبت وجود نداشت
  if (!appointment) {
    notFound();
  }

  // ======================================
  // پیام‌های خطای قابل نمایش
  // ======================================
  const errorMessages = {
    "missing-fields":
      "لطفاً پزشک، بیمار، تاریخ، ساعت و وضعیت نوبت را کامل انتخاب کن.",

    "invalid-date":
      "تاریخ یا ساعت انتخاب‌شده معتبر نیست.",

    "invalid-status":
      "وضعیت انتخاب‌شده معتبر نیست.",

    "doctor-not-found":
      "پزشک انتخاب‌شده پیدا نشد.",

    "patient-not-found":
      "بیمار انتخاب‌شده پیدا نشد.",

    "no-working-hours":
      "پزشک در این روز برنامه کاری فعالی ندارد.",

    "invalid-time":
      "این ساعت در برنامه کاری پزشک قرار ندارد.",

    "time-taken":
      "این ساعت برای پزشک انتخاب‌شده قبلاً رزرو شده است. ساعت دیگری را انتخاب کن.",

    "update-error":
      "ویرایش نوبت با خطا روبه‌رو شد. دوباره تلاش کن.",
  };

  // ======================================
  // Server Action ویرایش نوبت
  // ======================================
  async function updateAppointment(formData) {
    "use server";

    // دریافت داده‌های فرم
    const submittedAppointmentId = Number(
      formData.get("appointmentId")
    );

    const doctorId = Number(formData.get("doctorId"));

    const patientId = Number(formData.get("patientId"));

    const appointmentDateValue = String(
      formData.get("appointmentDate") || ""
    ).trim();

    const status = String(formData.get("status") || "").trim();

    const notes = String(formData.get("notes") || "").trim();

    // ======================================
    // بررسی اطلاعات پایه
    // ======================================
    if (
      !Number.isInteger(submittedAppointmentId) ||
      submittedAppointmentId <= 0 ||
      !Number.isInteger(doctorId) ||
      doctorId <= 0 ||
      !Number.isInteger(patientId) ||
      patientId <= 0 ||
      !appointmentDateValue
    ) {
      redirect(
        `/appointments/${appointmentId}/edit?error=missing-fields`
      );
    }

    // شناسه فرم باید با شناسه آدرس یکی باشد.
    if (submittedAppointmentId !== appointmentId) {
      notFound();
    }

    // بررسی معتبر بودن وضعیت
    if (!appointmentStatuses.includes(status)) {
      redirect(
        `/appointments/${appointmentId}/edit?error=invalid-status`
      );
    }

    // تاریخ و ساعت باید به شکل زیر باشند:
    // 2026-06-22T09:20
    if (
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(
        appointmentDateValue
      )
    ) {
      redirect(
        `/appointments/${appointmentId}/edit?error=invalid-date`
      );
    }

    // جداکردن تاریخ و ساعت
    const [appointmentDay, appointmentTime] =
      appointmentDateValue.split("T");

    // بررسی معتبر بودن تاریخ و ساعت
    if (
      !isValidDateInput(appointmentDay) ||
      !isValidTimeInput(appointmentTime)
    ) {
      redirect(
        `/appointments/${appointmentId}/edit?error=invalid-date`
      );
    }

    // تبدیل تاریخ به شماره روز هفته
    const dayOfWeek = getWeekDayIdFromDate(appointmentDay);

    // ======================================
    // دریافت نوبت فعلی، پزشک، بیمار و برنامه کاری
    // ======================================
    const [
      currentAppointment,
      doctor,
      patient,
      availability,
    ] = await Promise.all([
      prisma.appointment.findUnique({
        where: {
          id: appointmentId,
        },

        select: {
          id: true,
          doctorId: true,
          patientId: true,
        },
      }),

      prisma.doctor.findUnique({
        where: {
          id: doctorId,
        },

        select: {
          id: true,
        },
      }),

      prisma.patient.findUnique({
        where: {
          id: patientId,
        },

        select: {
          id: true,
        },
      }),

      prisma.doctorAvailability.findUnique({
        where: {
          doctorId_dayOfWeek: {
            doctorId,
            dayOfWeek,
          },
        },
      }),
    ]);

    // اگر نوبت فعلی حذف شده باشد
    if (!currentAppointment) {
      notFound();
    }

    // بررسی وجود پزشک
    if (!doctor) {
      redirect(
        `/appointments/${appointmentId}/edit?error=doctor-not-found`
      );
    }

    // بررسی وجود بیمار
    if (!patient) {
      redirect(
        `/appointments/${appointmentId}/edit?error=patient-not-found`
      );
    }

    // بررسی برنامه کاری پزشک
    if (!availability || !availability.isActive) {
      redirect(
        `/appointments/${appointmentId}/edit?error=no-working-hours`
      );
    }

    // ======================================
    // بررسی اینکه ساعت انتخاب‌شده داخل
    // برنامه کاری پزشک باشد.
    // ======================================
    const selectedMinutes = timeToMinutes(appointmentTime);

    const startMinutes = timeToMinutes(availability.startTime);

    const endMinutes = timeToMinutes(availability.endTime);

    const slotMinutes = availability.slotMinutes;

    const isTimeInsideSchedule =
      selectedMinutes >= startMinutes &&
      selectedMinutes + slotMinutes <= endMinutes &&
      (selectedMinutes - startMinutes) % slotMinutes === 0;

    // ساعت انتخاب‌شده معتبر نیست.
    if (!isTimeInsideSchedule) {
      redirect(
        `/appointments/${appointmentId}/edit?error=invalid-time`
      );
    }

    // ======================================
    // تبدیل تاریخ و ساعت تهران به زمان استاندارد
    // قابل ذخیره در دیتابیس
    // ======================================
    const appointmentDate = zonedDateTimeToUtc(
      appointmentDay,
      appointmentTime
    );

    // ======================================
    // بررسی تداخل ساعت
    //
    // نوبت فعلی از بررسی کنار گذاشته می‌شود.
    // ======================================
    const conflictingAppointment =
      await prisma.appointment.findFirst({
        where: {
          doctorId,
          appointmentDate,

          id: {
            not: appointmentId,
          },
        },

        select: {
          id: true,
        },
      });

    // اگر ساعت قبلاً رزرو شده باشد
    if (conflictingAppointment) {
      redirect(
        `/appointments/${appointmentId}/edit?error=time-taken`
      );
    }

    try {
      // ======================================
      // ذخیره تغییرات نوبت
      // ======================================
      await prisma.appointment.update({
        where: {
          id: appointmentId,
        },

        data: {
          doctorId,
          patientId,
          appointmentDate,
          status,
          notes: notes || null,
        },
      });
    } catch (error) {
      // بررسی تداخل هم‌زمان در سطح دیتابیس
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      ) {
        redirect(
          `/appointments/${appointmentId}/edit?error=time-taken`
        );
      }

      console.error("Update appointment error:", error);

      redirect(
        `/appointments/${appointmentId}/edit?error=update-error`
      );
    }

    // ======================================
    // تازه‌سازی صفحه‌های مرتبط
    // ======================================
    revalidatePath("/");
    revalidatePath("/appointments");
    revalidatePath("/appointments/new");
    revalidatePath("/calendar");
    revalidatePath("/reports");

    // پرونده پزشک قبلی و جدید
    revalidatePath(`/doctors/${currentAppointment.doctorId}`);
    revalidatePath(`/doctors/${doctorId}`);

    // پرونده بیمار قبلی و جدید
    revalidatePath(`/patients/${currentAppointment.patientId}`);
    revalidatePath(`/patients/${patientId}`);

    // صفحه ویرایش نوبت
    revalidatePath(`/appointments/${appointmentId}/edit`);

    // بازگشت به لیست نوبت‌ها
    redirect("/appointments?message=updated");
  }

  // ======================================
  // تبدیل تاریخ ثبت‌شده به مقدار مناسب فرم
  // ======================================
  const appointmentForForm = {
    id: appointment.id,

    doctorId: appointment.doctorId,
    patientId: appointment.patientId,

    appointmentDay: getDateInTehran(
      appointment.appointmentDate
    ),

    appointmentTime: getTimeInTehran(
      appointment.appointmentDate
    ),

    status: appointment.status,
    notes: appointment.notes,
  };

  return (
    <EditAppointmentForm
      doctors={doctors}
      patients={patients}
      appointment={appointmentForForm}
      updateAppointment={updateAppointment}
      errorMessage={error ? errorMessages[error] : null}
    />
  );
}