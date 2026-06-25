// ======================================
// Route Handler مربوط به Auth.js
//
// این فایل درخواست‌های ورود، خروج و Session
// را به Auth.js متصل می‌کند.
// ======================================

import { handlers } from "../../../../../auth";

// Routeهای GET و POST موردنیاز Auth.js
export const { GET, POST } = handlers;