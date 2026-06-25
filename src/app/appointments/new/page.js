import { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import NewAppointmentForm from "../../../components/NewAppointmentForm";
import { prisma } from "../../../lib/prisma";
import {
  getWeekDayIdFromDate,
  isValidDateInput,
  isValidTimeInput,
  timeToMinutes,
  zonedDateTimeToUtc,
} from "../../../lib/appointment-utils";

// ======================================
// صفحه ثبت نوبت جدید
// ======================================
export default async function NewAppointmentPage({
  searchParams,
}) {
  // در نسخه‌های جدید Next.js ممکن است searchParams Promise باشد.
  const params = await searchParams;

  // دریافت کد خطای برگشتی از آدرس صفحه
  const error = String(params?.error || "").trim();

  // ======================================
  // متن خطاهای قابل نمایش به کاربر
  // ======================================
  const errorMessages = {
    "missing-fields":
      "لطفاً پزشک، بیمار، تاریخ و ساعت نوبت را کامل انتخاب کن.",

    "invalid-date":
      "تاریخ یا ساعت انتخاب‌شده معتبر نیست.",

    "doctor-not-found":
      "پزشک انتخاب‌شده پیدا نشد.",

    "patient-not-found":
      "بیمار انتخاب‌شده پیدا نشد.",

    "no-working-hours":
      "پزشک در این روز برنامه کاری فعالی ندارد.",

    "invalid-time":
      "این ساعت در برنامه کاری پزشک قرار ندارد.",

    "time-taken":
      "این ساعت لحظاتی قبل توسط شخص دیگری رزرو شده است. ساعت دیگری را انتخاب کن.",

    "create-error":
      "ثبت نوبت با خطا روبه‌رو شد. دوباره تلاش کن.",
  };

  // ======================================
  // دریافت پزشکان برای لیست انتخاب
  // ======================================
  const doctors = await prisma.doctor.findMany({
    select: {
      id: true,
      name: true,
      specialty: true,
    },

    orderBy: {
      name: "asc",
    },
  });

  // ======================================
  // دریافت بیماران برای لیست انتخاب
  // ======================================
  const patients = await prisma.patient.findMany({
    select: {
      id: true,
      name: true,
      phone: true,
    },

    orderBy: {
      name: "asc",
    },
  });

  // ======================================
  // Server Action ثبت نوبت
  //
  // حتی در صورت دستکاری فرم توسط کاربر،
  // اطلاعات در سمت سرور دوباره بررسی می‌شوند.
  // ======================================
  async function createAppointment(formData) {
    "use server";

    // دریافت داده‌ها از فرم
    const doctorId = Number(formData.get("doctorId"));
    const patientId = Number(formData.get("patientId"));

    const appointmentDateValue = String(
      formData.get("appointmentDate") || ""
    ).trim();

    const notes = String(formData.get("notes") || "").trim();

    // ======================================
    // بررسی اولیه اطلاعات ضروری
    // ======================================
    if (
      !Number.isInteger(doctorId) ||
      doctorId <= 0 ||
      !Number.isInteger(patientId) ||
      patientId <= 0 ||
      !appointmentDateValue
    ) {
      redirect("/appointments/new?error=missing-fields");
    }

    // مقدار مورد انتظار:
    // 2026-06-22T09:20
    if (
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(
        appointmentDateValue
      )
    ) {
      redirect("/appointments/new?error=invalid-date");
    }

    // جداکردن تاریخ و ساعت
    const [appointmentDay, appointmentTime] =
      appointmentDateValue.split("T");

    // بررسی اعتبار تاریخ و ساعت
    if (
      !isValidDateInput(appointmentDay) ||
      !isValidTimeInput(appointmentTime)
    ) {
      redirect("/appointments/new?error=invalid-date");
    }

    // تشخیص روز هفته
    const dayOfWeek = getWeekDayIdFromDate(appointmentDay);

    // ======================================
    // بررسی پزشک، بیمار و برنامه کاری پزشک
    // ======================================
    const [doctor, patient, availability] = await Promise.all([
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

    // بررسی وجود پزشک
    if (!doctor) {
      redirect("/appointments/new?error=doctor-not-found");
    }

    // بررسی وجود بیمار
    if (!patient) {
      redirect("/appointments/new?error=patient-not-found");
    }

    // بررسی فعال بودن برنامه کاری پزشک در روز انتخاب‌شده
    if (!availability || !availability.isActive) {
      redirect("/appointments/new?error=no-working-hours");
    }

    // ======================================
    // بررسی اینکه ساعت انتخابی واقعاً در بازه کاری
    // و مطابق فاصله زمانی اسلات‌ها باشد.
    // ======================================
    const selectedMinutes = timeToMinutes(appointmentTime);
    const startMinutes = timeToMinutes(availability.startTime);
    const endMinutes = timeToMinutes(availability.endTime);
    const slotMinutes = availability.slotMinutes;

    const isTimeInsideSchedule =
      selectedMinutes >= startMinutes &&
      selectedMinutes + slotMinutes <= endMinutes &&
      (selectedMinutes - startMinutes) % slotMinutes === 0;

    // ساعت انتخابی خارج از برنامه کاری پزشک است.
    if (!isTimeInsideSchedule) {
      redirect("/appointments/new?error=invalid-time");
    }

    // ======================================
    // تبدیل تاریخ و ساعت تهران به تاریخ استاندارد
    // برای ذخیره در دیتابیس
    // ======================================
    const appointmentDate = zonedDateTimeToUtc(
      appointmentDay,
      appointmentTime
    );

    // ======================================
    // بررسی تکراری نبودن نوبت قبل از ثبت
    // ======================================
    const existingAppointment =
      await prisma.appointment.findUnique({
        where: {
          doctorId_appointmentDate: {
            doctorId,
            appointmentDate,
          },
        },

        select: {
          id: true,
        },
      });

    // ساعت قبلاً رزرو شده است.
    if (existingAppointment) {
      redirect("/appointments/new?error=time-taken");
    }

    try {
      // ======================================
      // ثبت نوبت جدید
      // ======================================
      await prisma.appointment.create({
        data: {
          doctorId,
          patientId,
          appointmentDate,

          // وضعیت اولیه نوبت
          status: "رزرو شده",

          // متن خالی را به شکل null ذخیره می‌کنیم.
          notes: notes || null,
        },
      });
    } catch (error) {
      // در شرایط ثبت هم‌زمان یک اسلات، Prisma خطای P2002 می‌دهد.
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      ) {
        redirect("/appointments/new?error=time-taken");
      }

      console.error("Create appointment error:", error);

      redirect("/appointments/new?error=create-error");
    }

    // ======================================
    // تازه‌سازی صفحه‌های وابسته
    // ======================================
    revalidatePath("/");
    revalidatePath("/appointments");
    revalidatePath("/appointments/new");
    revalidatePath("/calendar");
    revalidatePath("/reports");

    // انتقال به فهرست نوبت‌ها
    redirect("/appointments");
  }

  return (
    <NewAppointmentForm
      doctors={doctors}
      patients={patients}
      createAppointment={createAppointment}
      errorMessage={error ? errorMessages[error] || null : null}
    />
  );
}