// ======================================
// فایل ساخت داده‌های اولیه پروژه
//
// این فایل چند حساب نمونه می‌سازد:
//
// مدیر:
// username: admin
// password: admin123
//
// پزشک:
// username: doctor.ahmadi
// password: doctor123
//
// این رمزها فقط برای اجرای آزمایشی پروژه هستند.
// ======================================

// Prisma Client برای ارتباط با دیتابیس
const { PrismaClient } = require("@prisma/client");

// bcryptjs برای هش‌کردن رمز عبور
const bcrypt = require("bcryptjs");

// ساخت نمونه Prisma Client
const prisma = new PrismaClient();

// ======================================
// تابع اصلی Seed
// ======================================
async function main() {
  // --------------------------------------
  // ساخت یا به‌روزرسانی پزشک نمونه
  //
  // از upsert استفاده شده تا با اجرای چندباره فایل،
  // پزشک تکراری ساخته نشود.
  // --------------------------------------
  const doctor = await prisma.doctor.upsert({
    where: {
      phone: "09121234567",
    },

    update: {
      name: "دکتر احمدی",
      specialty: "قلب و عروق",
    },

    create: {
      name: "دکتر احمدی",
      specialty: "قلب و عروق",
      phone: "09121234567",
    },
  });

  // --------------------------------------
  // هش‌کردن رمز مدیر
  //
  // عدد 12 مقدار مناسبی برای پیچیدگی هش در پروژه محلی است.
  // --------------------------------------
  const adminPasswordHash = await bcrypt.hash(
    "admin123",
    12
  );

  // --------------------------------------
  // ساخت یا به‌روزرسانی حساب مدیر
  //
  // مدیر به هیچ پزشکی وصل نیست.
  // --------------------------------------
  await prisma.user.upsert({
    where: {
      username: "admin",
    },

    update: {
      passwordHash: adminPasswordHash,
      role: "ADMIN",
      doctorId: null,
    },

    create: {
      username: "admin",
      passwordHash: adminPasswordHash,
      role: "ADMIN",
    },
  });

  // --------------------------------------
  // هش‌کردن رمز پزشک نمونه
  // --------------------------------------
  const doctorPasswordHash = await bcrypt.hash(
    "doctor123",
    12
  );

  // --------------------------------------
  // ساخت یا به‌روزرسانی حساب پزشک
  //
  // این حساب به پزشک نمونه‌ای که بالاتر ساخته شد
  // متصل می‌شود.
  // --------------------------------------
  await prisma.user.upsert({
    where: {
      username: "doctor.ahmadi",
    },

    update: {
      passwordHash: doctorPasswordHash,
      role: "DOCTOR",
      doctorId: doctor.id,
    },

    create: {
      username: "doctor.ahmadi",
      passwordHash: doctorPasswordHash,
      role: "DOCTOR",
      doctorId: doctor.id,
    },
  });

  console.log("");
  console.log("داده‌های اولیه با موفقیت ساخته شدند.");
  console.log("");
  console.log("حساب مدیر:");
  console.log("username: admin");
  console.log("password: admin123");
  console.log("");
  console.log("حساب پزشک:");
  console.log("username: doctor.ahmadi");
  console.log("password: doctor123");
  console.log("");
}

// ======================================
// اجرای Seed و مدیریت خطا
// ======================================
main()
  .catch((error) => {
    console.error("خطا در اجرای Seed:");
    console.error(error);

    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });