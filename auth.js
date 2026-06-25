// ======================================
// تنظیم اصلی ورود کاربران با Auth.js
// ======================================

import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";

import { prisma } from "./src/lib/prisma";
import { authConfig } from "./auth.config";

// ======================================
// ساخت Auth.js
//
// این فایل چهار ابزار اصلی در اختیار پروژه می‌گذارد:
//
// auth()    = دریافت کاربر واردشده
// signIn()  = ورود
// signOut() = خروج
// handlers  = Route Handler مربوط به Auth.js
// ======================================
export const {
  handlers,
  auth,
  signIn,
  signOut,
} = NextAuth({
  // تنظیم لازم برای اجرای محلی پروژه
  trustHost: true,

  // تنظیمات مشترک JWT و Session
  ...authConfig,

  // ======================================
  // Provider ورود با نام کاربری و رمز عبور
  // ======================================
  providers: [
    Credentials({
      name: "نام کاربری و رمز عبور",

      credentials: {
        username: {
          label: "نام کاربری",
          type: "text",
        },

        password: {
          label: "رمز عبور",
          type: "password",
        },
      },

      // ======================================
      // بررسی نام کاربری و رمز عبور
      //
      // این تابع فقط در سمت سرور اجرا می‌شود.
      // ======================================
      async authorize(credentials) {
        // دریافت نام کاربری و یکسان‌سازی آن
        const username = String(
          credentials?.username || ""
        )
          .trim()
          .toLowerCase();

        // رمز عبور نباید trim شود،
        // چون فاصله هم می‌تواند بخشی از رمز باشد.
        const password = String(
          credentials?.password || ""
        );

        // --------------------------------------
        // بررسی اولیه اطلاعات ورودی
        // --------------------------------------
        if (
          username.length < 3 ||
          username.length > 50 ||
          password.length < 6 ||
          password.length > 72
        ) {
          return null;
        }

        // --------------------------------------
        // دریافت کاربر از دیتابیس
        //
        // اگر کاربر پزشک باشد، اطلاعات پزشک مرتبط هم گرفته می‌شود.
        // --------------------------------------
        const user = await prisma.user.findUnique({
          where: {
            username,
          },

          include: {
            doctor: {
              select: {
                id: true,
                name: true,
                specialty: true,
              },
            },
          },
        });

        // اگر نام کاربری وجود ندارد
        if (!user) {
          return null;
        }

        // --------------------------------------
        // مقایسه رمز واردشده با هش موجود در دیتابیس
        // --------------------------------------
        const isPasswordCorrect = await bcrypt.compare(
          password,
          user.passwordHash
        );

        // اگر رمز اشتباه بود
        if (!isPasswordCorrect) {
          return null;
        }

        // --------------------------------------
        // اطلاعات کاربر واردشده
        //
        // این داده‌ها داخل JWT و Session قرار می‌گیرند.
        // --------------------------------------
        return {
          id: String(user.id),

          // نامی که در Sidebar نمایش داده می‌شود
          name: user.doctor?.name || "مدیر سامانه",

          username: user.username,

          role: user.role,

          doctorId: user.doctorId,
        };
      },
    }),
  ],
});