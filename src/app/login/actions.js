"use server";

// ======================================
// Server Actionهای صفحه ورود و خروج
// ======================================

import { AuthError } from "next-auth";
import { redirect } from "next/navigation";

import { signIn, signOut } from "../../../auth";

// ======================================
// ورود کاربر
// ======================================
export async function login(formData) {
  // دریافت نام کاربری
  const username = String(
    formData.get("username") || ""
  )
    .trim()
    .toLowerCase();

  // دریافت رمز عبور
  const password = String(
    formData.get("password") || ""
  );

  // --------------------------------------
  // اعتبارسنجی اولیه فرم
  // --------------------------------------
  if (!username || !password) {
    redirect("/login?error=missing-fields");
  }

  try {
    // --------------------------------------
    // ورود با Credentials Provider
    //
    // بعد از ورود موفق، کاربر وارد after-login می‌شود
    // تا براساس نقش خود به پنل مناسب منتقل شود.
    // --------------------------------------
    await signIn("credentials", {
      username,
      password,
      redirectTo: "/after-login",
    });
  } catch (error) {
    // --------------------------------------
    // خطاهای مربوط به نام کاربری یا رمز
    // --------------------------------------
    if (error instanceof AuthError) {
      if (error.type === "CredentialsSignin") {
        redirect("/login?error=invalid-credentials");
      }

      redirect("/login?error=login-failed");
    }

    // redirect هم به صورت خطا پرتاب می‌شود،
    // بنابراین خطاهای غیر AuthError را دوباره پرتاب می‌کنیم.
    throw error;
  }
}

// ======================================
// خروج کاربر
// ======================================
export async function logout() {
  // خروج کاربر و برگشت به صفحه ورود
  await signOut({
    redirectTo: "/login",
  });
}