import { NextResponse } from "next/server";
import { prisma } from "../../../lib/prisma";
import {
  buildTimeSlots,
  getNextDateInput,
  getTimeInTehran,
  getWeekDayIdFromDate,
  getWeekDayTitleFromDate,
  isValidDateInput,
  zonedDateTimeToUtc,
} from "../../../lib/appointment-utils";

// ======================================
// API دریافت ساعت‌های آزاد پزشک
//
// نمونه درخواست برای ثبت نوبت جدید:
// /api/available-slots?doctorId=1&date=2026-06-22
//
// نمونه درخواست برای ویرایش نوبت:
// /api/available-slots?doctorId=1&date=2026-06-22&excludeAppointmentId=5
//
// در حالت ویرایش، نوبت فعلی از لیست نوبت‌های رزرو شده
// حذف می‌شود تا ساعت خودش همچنان قابل انتخاب بماند.
// ======================================
export async function GET(request) {
  // گرفتن پارامترهای URL
  const { searchParams } = new URL(request.url);

  // شناسه پزشک
  const doctorId = Number(searchParams.get("doctorId"));

  // تاریخ نوبت
  const appointmentDay = String(
    searchParams.get("date") || ""
  ).trim();

  // شناسه نوبتی که هنگام ویرایش باید از بررسی رزرو حذف شود
  const rawExcludeAppointmentId = String(
    searchParams.get("excludeAppointmentId") || ""
  ).trim();

  const excludeAppointmentId = rawExcludeAppointmentId
    ? Number(rawExcludeAppointmentId)
    : null;

  // ======================================
  // بررسی معتبر بودن پزشک
  // ======================================
  if (!Number.isInteger(doctorId) || doctorId <= 0) {
    return NextResponse.json(
      {
        message: "شناسه پزشک معتبر نیست.",
      },
      {
        status: 400,
      }
    );
  }

  // ======================================
  // بررسی معتبر بودن تاریخ
  // ======================================
  if (!isValidDateInput(appointmentDay)) {
    return NextResponse.json(
      {
        message: "تاریخ انتخاب‌شده معتبر نیست.",
      },
      {
        status: 400,
      }
    );
  }

  // ======================================
  // اگر شناسه نوبت برای حذف از بررسی ارسال شده،
  // باید یک عدد معتبر باشد.
  // ======================================
  if (
    rawExcludeAppointmentId &&
    (!Number.isInteger(excludeAppointmentId) ||
      excludeAppointmentId <= 0)
  ) {
    return NextResponse.json(
      {
        message: "شناسه نوبت معتبر نیست.",
      },
      {
        status: 400,
      }
    );
  }

  // شماره روز هفته برای پیدا کردن برنامه کاری پزشک
  const dayOfWeek = getWeekDayIdFromDate(appointmentDay);

  // ======================================
  // دریافت اطلاعات لازم به‌صورت هم‌زمان
  // ======================================
  const [doctor, availability, excludedAppointment] =
    await Promise.all([
      // بررسی وجود پزشک
      prisma.doctor.findUnique({
        where: {
          id: doctorId,
        },

        select: {
          id: true,
          name: true,
        },
      }),

      // دریافت برنامه کاری همان روز
      prisma.doctorAvailability.findUnique({
        where: {
          doctorId_dayOfWeek: {
            doctorId,
            dayOfWeek,
          },
        },
      }),

      // بررسی نوبتی که باید از رزروها کنار گذاشته شود
      //
      // فقط زمانی حذف می‌شود که واقعاً متعلق به همین پزشک باشد.
      excludeAppointmentId
        ? prisma.appointment.findFirst({
            where: {
              id: excludeAppointmentId,
              doctorId,
            },

            select: {
              id: true,
            },
          })
        : null,
    ]);

  // اگر پزشک وجود نداشت
  if (!doctor) {
    return NextResponse.json(
      {
        message: "پزشک انتخاب‌شده پیدا نشد.",
      },
      {
        status: 404,
      }
    );
  }

  // اگر برنامه کاری برای آن روز وجود ندارد
  // یا روز موردنظر غیرفعال است
  if (!availability || !availability.isActive) {
    return NextResponse.json({
      slots: [],
      schedule: null,
      weekDayTitle: getWeekDayTitleFromDate(appointmentDay),
      message:
        "برای این پزشک در این روز برنامه کاری فعالی ثبت نشده است.",
    });
  }

  // ======================================
  // بازه ابتدای روز تا ابتدای روز بعد
  //
  // برای دریافت فقط نوبت‌های همان روز
  // ======================================
  const startOfDay = zonedDateTimeToUtc(
    appointmentDay,
    "00:00"
  );

  const endOfDay = zonedDateTimeToUtc(
    getNextDateInput(appointmentDay),
    "00:00"
  );

  // ======================================
  // شرط جست‌وجوی نوبت‌های رزرو شده
  // ======================================
  const appointmentsWhere = {
    doctorId,

    appointmentDate: {
      gte: startOfDay,
      lt: endOfDay,
    },
  };

  // در حالت ویرایش، نوبت فعلی از رزروها حذف می‌شود.
  if (excludedAppointment) {
    appointmentsWhere.id = {
      not: excludedAppointment.id,
    };
  }

  // دریافت تمام نوبت‌های رزرو شده پزشک در روز انتخاب‌شده
  const appointments = await prisma.appointment.findMany({
    where: appointmentsWhere,

    select: {
      appointmentDate: true,
    },
  });

  // ======================================
  // تبدیل ساعت‌های رزرو شده به Set
  //
  // نمونه:
  // Set(["09:00", "09:20", "09:40"])
  // ======================================
  const reservedTimes = new Set(
    appointments.map((appointment) =>
      getTimeInTehran(appointment.appointmentDate)
    )
  );

  // ساخت تمام ساعت‌های مجاز بر اساس برنامه کاری
  const allSlots = buildTimeSlots(
    availability.startTime,
    availability.endTime,
    availability.slotMinutes
  );

  // حذف ساعت‌های رزرو شده از ساعت‌های قابل انتخاب
  const availableSlots = allSlots.filter(
    (slot) => !reservedTimes.has(slot)
  );

  // ======================================
  // ارسال داده به فرم ثبت یا ویرایش نوبت
  // ======================================
  return NextResponse.json({
    slots: availableSlots,

    weekDayTitle: getWeekDayTitleFromDate(appointmentDay),

    schedule: {
      startTime: availability.startTime,
      endTime: availability.endTime,
      slotMinutes: availability.slotMinutes,
    },

    message:
      availableSlots.length === 0
        ? "تمام ساعت‌های این روز رزرو شده‌اند."
        : null,
  });
}