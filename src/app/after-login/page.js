import { redirect } from "next/navigation";

import { auth } from "../../../auth";

// ======================================
// صفحه واسط بعد از ورود
//
// این صفحه براساس نقش کاربر تعیین می‌کند
// که کاربر وارد کدام پنل شود.
// ======================================
export default async function AfterLoginPage() {
  // دریافت Session کاربر واردشده
  const session = await auth();

  // اگر Session وجود نداشت، کاربر باید وارد شود.
  if (!session?.user) {
    redirect("/login");
  }

  // پزشک فقط وارد پنل پزشک می‌شود.
  if (session.user.role === "DOCTOR") {
    redirect("/doctor-panel");
  }

  // مدیر وارد داشبورد اصلی سامانه می‌شود.
  redirect("/");
}