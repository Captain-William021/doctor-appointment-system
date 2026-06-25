"use client";

import { useCallback, useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";

// ======================================
// کامپوننت جست‌وجوی سریع
//
// با کمی مکث بعد از تایپ کاربر، آدرس صفحه
// به‌روزرسانی می‌شود و نتایج جدید از سرور
// دریافت خواهند شد.
// ======================================
export default function QuickSearchForm({
  path,
  label,
  placeholder,
  initialValue = "",
}) {
  // برای تغییر آدرس صفحه بدون رفرش کامل مرورگر
  const router = useRouter();

  // وضعیت در حال دریافت نتایج جدید
  const [isPending, startTransition] = useTransition();

  // مقدار فعلی داخل کادر جست‌وجو
  const [value, setValue] = useState(initialValue);

  // آخرین مقداری که واقعاً برای جست‌وجو ارسال شده است.
  // این مقدار جلوی درخواست تکراری را می‌گیرد.
  const [lastRequestedValue, setLastRequestedValue] = useState(
    initialValue.trim()
  );

  // ======================================
  // زمانی که آدرس صفحه تغییر کند،
  // مقدار ورودی را با مقدار موجود در URL
  // هماهنگ می‌کنیم.
  // ======================================
  useEffect(() => {
    setValue(initialValue);
    setLastRequestedValue(initialValue.trim());
  }, [initialValue]);

  // ======================================
  // انتقال به صفحه همراه عبارت جست‌وجو
  // ======================================
  const navigateToSearch = useCallback(
    (nextValue) => {
      // حذف فاصله‌های اضافی ابتدا و انتهای متن
      const cleanedValue = nextValue.trim();

      // ثبت آخرین مقدار ارسال‌شده
      setLastRequestedValue(cleanedValue);

      // اگر مقدار خالی باشد، فیلتر جست‌وجو حذف می‌شود.
      const targetUrl = cleanedValue
        ? `${path}?q=${encodeURIComponent(cleanedValue)}`
        : path;

      // تغییر URL بدون اسکرول کردن به ابتدای صفحه
      startTransition(() => {
        router.replace(targetUrl, {
          scroll: false,
        });
      });
    },
    [path, router]
  );

  // ======================================
  // جست‌وجو با مکث کوتاه پس از تایپ
  //
  // این مکث باعث می‌شود با هر حرف تایپ‌شده،
  // درخواست جداگانه به سرور ارسال نشود.
  // ======================================
  useEffect(() => {
    const cleanedValue = value.trim();

    // اگر مقدار فعلی همان مقدار قبلی است،
    // درخواست جدید لازم نیست.
    if (cleanedValue === lastRequestedValue) {
      return;
    }

    // 350 میلی‌ثانیه بعد از توقف تایپ، جست‌وجو انجام می‌شود.
    const timer = window.setTimeout(() => {
      navigateToSearch(cleanedValue);
    }, 350);

    // هنگام تایپ دوباره، تایمر قبلی پاک می‌شود.
    return () => {
      window.clearTimeout(timer);
    };
  }, [value, lastRequestedValue, navigateToSearch]);

  // ======================================
  // جست‌وجوی فوری با کلید Enter
  // ======================================
  function handleSubmit(event) {
    event.preventDefault();

    navigateToSearch(value);
  }

  // ======================================
  // پاک‌کردن جست‌وجو
  // ======================================
  function clearSearch() {
    setValue("");
    navigateToSearch("");
  }

  return (
    <form onSubmit={handleSubmit}>
      {/* برای دسترسی بهتر، label مخفی داریم. */}
      <label htmlFor={`quick-search-${path}`} className="sr-only">
        {label}
      </label>

      <div className="flex flex-col gap-3 sm:flex-row">
        {/* کادر ورودی جست‌وجو */}
        <div className="relative min-w-0 flex-1">
          <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-lg text-slate-400">
            🔎
          </span>

          <input
            id={`quick-search-${path}`}
            type="search"
            value={value}
            onChange={(event) => setValue(event.target.value)}
            placeholder={placeholder}
            autoComplete="off"
            className="w-full rounded-xl border border-slate-300 bg-white py-3 pr-11 pl-12 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
          />

          {/* دکمه پاک‌کردن فقط زمانی دیده می‌شود که متنی وجود داشته باشد. */}
          {value && (
            <button
              type="button"
              onClick={clearSearch}
              className="absolute left-3 top-1/2 -translate-y-1/2 rounded-md px-2 py-1 text-sm text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
              title="پاک‌کردن جست‌وجو"
              aria-label="پاک‌کردن جست‌وجو"
            >
              ✕
            </button>
          )}
        </div>

        {/* دکمه جست‌وجوی فوری */}
        <button
          type="submit"
          className="rounded-xl bg-blue-600 px-5 py-3 text-sm font-medium text-white transition hover:bg-blue-700 disabled:cursor-wait disabled:bg-blue-400"
          disabled={isPending}
        >
          {isPending ? "در حال جست‌وجو..." : "جست‌وجو"}
        </button>
      </div>

      {/* متن راهنما */}
      <p className="mt-3 text-xs text-slate-500">
        نتایج پس از مکث کوتاه هنگام تایپ، خودکار به‌روزرسانی می‌شوند.
      </p>
    </form>
  );
}