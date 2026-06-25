// ======================================
// ابزارهای مشترک برای تاریخ، ساعت و نوبت‌دهی
//
// تمام ساعت‌ها در سامانه بر اساس زمان تهران
// محاسبه و ذخیره می‌شوند.
// ======================================

export const TEHRAN_TIME_ZONE = "Asia/Tehran";

// ======================================
// روزهای هفته مطابق مدل DoctorAvailability
//
// 0 = شنبه
// 1 = یکشنبه
// 2 = دوشنبه
// 3 = سه‌شنبه
// 4 = چهارشنبه
// 5 = پنج‌شنبه
// 6 = جمعه
// ======================================
export const weekDays = [
  { id: 0, title: "شنبه" },
  { id: 1, title: "یکشنبه" },
  { id: 2, title: "دوشنبه" },
  { id: 3, title: "سه‌شنبه" },
  { id: 4, title: "چهارشنبه" },
  { id: 5, title: "پنج‌شنبه" },
  { id: 6, title: "جمعه" },
];

// ======================================
// بررسی معتبر بودن تاریخ به فرمت زیر:
//
// 2026-06-22
// ======================================
export function isValidDateInput(value) {
  // بررسی شکل اولیه تاریخ
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const [year, month, day] = value.split("-").map(Number);

  // ساخت تاریخ UTC فقط برای بررسی درست بودن روز و ماه
  const testDate = new Date(Date.UTC(year, month - 1, day));

  return (
    testDate.getUTCFullYear() === year &&
    testDate.getUTCMonth() === month - 1 &&
    testDate.getUTCDate() === day
  );
}

// ======================================
// بررسی معتبر بودن ساعت به فرمت زیر:
//
// 09:00
// 14:30
// ======================================
export function isValidTimeInput(value) {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

// ======================================
// تبدیل ساعت به دقیقه
//
// مثال:
// 09:30 => 570 دقیقه
// ======================================
export function timeToMinutes(time) {
  const [hour, minute] = time.split(":").map(Number);

  return hour * 60 + minute;
}

// ======================================
// تبدیل دقیقه به ساعت
//
// مثال:
// 570 => 09:30
// ======================================
export function minutesToTime(totalMinutes) {
  const hour = Math.floor(totalMinutes / 60);
  const minute = totalMinutes % 60;

  return `${String(hour).padStart(2, "0")}:${String(
    minute
  ).padStart(2, "0")}`;
}

// ======================================
// ساخت بازه‌های زمانی قابل رزرو
//
// مثال:
// شروع: 09:00
// پایان: 10:00
// مدت: 20 دقیقه
//
// خروجی:
// ["09:00", "09:20", "09:40"]
// ======================================
export function buildTimeSlots(
  startTime,
  endTime,
  slotMinutes
) {
  const startMinutes = timeToMinutes(startTime);
  const endMinutes = timeToMinutes(endTime);

  const slots = [];

  // فقط زمانی ساعت جدید ساخته می‌شود که
  // مدت نوبت کامل تا پایان زمان ویزیت جا داشته باشد.
  for (
    let currentMinutes = startMinutes;
    currentMinutes + slotMinutes <= endMinutes;
    currentMinutes += slotMinutes
  ) {
    slots.push(minutesToTime(currentMinutes));
  }

  return slots;
}

// ======================================
// گرفتن اجزای یک Date در منطقه زمانی تهران
// ======================================
export function getTehranDateTimeParts(date) {
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone: TEHRAN_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });

  const parts = formatter.formatToParts(date);

  const values = {};

  for (const part of parts) {
    if (part.type !== "literal") {
      values[part.type] = Number(part.value);
    }
  }

  // در بعضی محیط‌ها ممکن است ساعت نیمه‌شب 24 برگردد.
  // آن را به 00 تبدیل می‌کنیم.
  if (values.hour === 24) {
    values.hour = 0;
  }

  return values;
}

// ======================================
// گرفتن ساعت ذخیره‌شده در دیتابیس به وقت تهران
//
// نمونه خروجی:
// 09:20
// ======================================
export function getTimeInTehran(date) {
  const parts = getTehranDateTimeParts(date);

  return `${String(parts.hour).padStart(2, "0")}:${String(
    parts.minute
  ).padStart(2, "0")}`;
}

// ======================================
// گرفتن تاریخ به فرمت ورودی HTML
//
// نمونه خروجی:
// 2026-06-22
// ======================================
export function getDateInTehran(date) {
  const parts = getTehranDateTimeParts(date);

  return `${parts.year}-${String(parts.month).padStart(
    2,
    "0"
  )}-${String(parts.day).padStart(2, "0")}`;
}

// ======================================
// دریافت اختلاف زمانی یک منطقه با UTC
//
// این تابع در تبدیل تاریخ تهران به زمان واقعی
// قابل ذخیره در دیتابیس استفاده می‌شود.
// ======================================
function getTimeZoneOffsetMilliseconds(date, timeZone) {
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });

  const parts = formatter.formatToParts(date);

  const values = {};

  for (const part of parts) {
    if (part.type !== "literal") {
      values[part.type] = Number(part.value);
    }
  }

  if (values.hour === 24) {
    values.hour = 0;
  }

  const timeAsUtc = Date.UTC(
    values.year,
    values.month - 1,
    values.day,
    values.hour,
    values.minute,
    values.second
  );

  return timeAsUtc - date.getTime();
}

// ======================================
// تبدیل تاریخ و ساعت تهران به Date واقعی
// برای ذخیره استاندارد در دیتابیس
//
// مثال:
// "2026-06-22" + "09:00"
// ======================================
export function zonedDateTimeToUtc(dateInput, timeInput) {
  const [year, month, day] = dateInput.split("-").map(Number);

  const [hour, minute] = timeInput.split(":").map(Number);

  // ابتدا تاریخ را به شکل UTC حدس می‌زنیم.
  const utcGuess = new Date(
    Date.UTC(year, month - 1, day, hour, minute, 0)
  );

  // اختلاف زمانی تهران با UTC را می‌گیریم.
  const firstOffset = getTimeZoneOffsetMilliseconds(
    utcGuess,
    TEHRAN_TIME_ZONE
  );

  let finalDate = new Date(utcGuess.getTime() - firstOffset);

  // یک بار دیگر اختلاف زمانی را بررسی می‌کنیم
  // تا تبدیل در همه حالت‌ها دقیق‌تر باشد.
  const secondOffset = getTimeZoneOffsetMilliseconds(
    finalDate,
    TEHRAN_TIME_ZONE
  );

  if (secondOffset !== firstOffset) {
    finalDate = new Date(utcGuess.getTime() - secondOffset);
  }

  return finalDate;
}

// ======================================
// پیدا کردن شماره روز هفته بر اساس تاریخ
//
// خروجی مطابق مدل DoctorAvailability است.
//
// شنبه = 0
// یکشنبه = 1
// ...
// جمعه = 6
// ======================================
export function getWeekDayIdFromDate(dateInput) {
  const [year, month, day] = dateInput.split("-").map(Number);

  // در JavaScript:
// Sunday = 0
// Monday = 1
// ...
// Saturday = 6
  const javascriptDay = new Date(
    Date.UTC(year, month - 1, day)
  ).getUTCDay();

  // تبدیل ترتیب JavaScript به ترتیب سامانه
  return (javascriptDay + 1) % 7;
}

// ======================================
// نام فارسی روز هفته بر اساس تاریخ انتخاب‌شده
// ======================================
export function getWeekDayTitleFromDate(dateInput) {
  const weekDayId = getWeekDayIdFromDate(dateInput);

  return weekDays.find((day) => day.id === weekDayId)?.title || "";
}

// ======================================
// ساخت تاریخ روز بعد
//
// مثال:
// 2026-06-22 => 2026-06-23
// ======================================
export function getNextDateInput(dateInput) {
  const [year, month, day] = dateInput.split("-").map(Number);

  const date = new Date(Date.UTC(year, month - 1, day + 1));

  return `${date.getUTCFullYear()}-${String(
    date.getUTCMonth() + 1
  ).padStart(2, "0")}-${String(date.getUTCDate()).padStart(
    2,
    "0"
  )}`;
}