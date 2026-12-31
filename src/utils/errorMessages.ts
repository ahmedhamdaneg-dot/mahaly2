/**
 * Translates technical JavaScript, network, Firebase, or business-rule errors
 * into clear, friendly Arabic messages suitable for store staff.
 */
export function translateErrorToArabic(error: unknown): string {
  const raw =
    typeof error === 'string'
      ? error
      : error instanceof Error
        ? error.message
        : error && typeof error === 'object' && 'message' in error
          ? String((error as { message?: unknown }).message || '')
          : '';

  const text = raw.trim();
  if (!text) {
    return 'حدث خطأ غير متوقع، يرجى المحاولة مرة أخرى.';
  }

  const lower = text.toLowerCase();

  // Already clean Arabic message without raw SDK / stack-trace markers
  if (
    /[\u0600-\u06FF]/.test(text) &&
    !lower.includes('@firebase/') &&
    !lower.includes('conflict_') &&
    !lower.includes('missing or insufficient permissions') &&
    !lower.includes('could not reach cloud firestore') &&
    !lower.includes("didn't respond") &&
    !lower.includes('failed to fetch') &&
    !lower.includes('typeerror:') &&
    !lower.includes('referenceerror:') &&
    !lower.includes('syntaxerror:') &&
    !lower.includes('uncaught ') &&
    !/\berror:\s/i.test(text)
  ) {
    return text;
  }

  if (text.includes('CONFLICT_STOCK:') || lower.includes('insufficient stock')) {
    const productName = text.split('CONFLICT_STOCK:')[1]?.trim();
    return productName
      ? `الكمية المطلوبة من "${productName}" غير متوفرة حالياً في المخزون.`
      : 'الكمية المطلوبة غير متوفرة في المخزون، تم تحديث الرصيد من جهاز آخر.';
  }

  if (
    lower.includes('permission-denied') ||
    lower.includes('missing or insufficient permissions')
  ) {
    return 'عذراً، لا تملك صلاحية تنفيذ هذه العملية. تواصل مع مدير النظام.';
  }

  if (
    lower.includes('unavailable') ||
    lower.includes('network') ||
    lower.includes('failed to fetch') ||
    lower.includes('offline') ||
    lower.includes('could not reach cloud firestore') ||
    lower.includes("didn't respond")
  ) {
    return 'تعذر الوصول إلى خادم قاعدة البيانات السحابية حالياً. يرجى التحقق من اتصال الإنترنت وإعادة المحاولة.';
  }

  if (lower.includes('unauthenticated') || lower.includes('auth/')) {
    if (lower.includes('popup-closed-by-user')) {
      return 'تم إغلاق نافذة تسجيل الدخول قبل إتمام العملية.';
    }
    return 'انتهت جلسة تسجيل الدخول. يرجى تسجيل الدخول مرة أخرى للمتابعة.';
  }

  if (lower.includes('resource-exhausted') || lower.includes('quota')) {
    return 'تم الوصول إلى الحد الأقصى لعمليات المزامنة مؤقتاً. انتظر قليلاً ثم أعد المحاولة.';
  }

  if (lower.includes('not-found')) {
    return 'العنصر المطلوب غير موجود أو تم حذفه من جهاز آخر.';
  }

  if (lower.includes('aborted') || lower.includes('transaction')) {
    return 'تعارضت العملية مع تعديل متزامن على نفس البيانات. يرجى إعادة المحاولة.';
  }

  if (lower.includes('invalid-argument') || lower.includes('nan')) {
    return 'توجد قيمة غير صحيحة في الحقول المدخلة. تأكد من الأرقام والبيانات المطلوبة.';
  }

  if (lower.includes('chunk') || lower.includes('loading css')) {
    return 'يوجد تحديث جديد للتطبيق. أعد تحميل الصفحة لتحميل النسخة الأحدث.';
  }

  return 'تعذر إتمام العملية بسبب خطأ تقني بسيط. يمكنك إعادة المحاولة أو مراجعة البيانات المدخلة.';
}

/**
 * Maps Firebase Auth Google popup error codes to clear, actionable Arabic messages
 * (including the exact current hostname for auth/unauthorized-domain).
 */
export function formatGoogleAuthError(
  error: unknown,
  fallback = 'تعذر تسجيل الدخول بحساب Google حالياً. يرجى المحاولة مرة أخرى.'
): string {
  const code = (error as { code?: string })?.code || '';
  if (
    code === 'auth/popup-closed-by-user' ||
    code === 'auth/cancelled-popup-request'
  ) {
    return 'تم إلغاء نافذة التحقق من Google قبل إتمام العملية. يمكنك المحاولة مرة أخرى.';
  }
  if (code === 'auth/popup-blocked') {
    return 'المتصفح منع فتح نافذة Google المنبثقة. اسمح بالنوافذ المنبثقة ثم أعد المحاولة.';
  }
  if (code === 'auth/unauthorized-domain') {
    const host =
      typeof window !== 'undefined' && window.location?.hostname
        ? window.location.hostname
        : 'هذا النطاق';
    return `نطاق التشغيل الحالي (${host}) غير مضاف في Authorized domains داخل مشروع Firebase (Authentication ← Settings ← Authorized domains). أضف هذا النطاق ثم أعد المحاولة.`;
  }
  if (code === 'auth/operation-not-allowed') {
    return 'طريقة الدخول عبر Google غير مفعّلة في مشروع Firebase. افتح Authentication ← Sign-in method وفعّل Google ثم أعد المحاولة.';
  }
  if (code === 'auth/configuration-not-found') {
    return 'خدمة Firebase Authentication غير مهيأة في المشروع الحالي بعد. افتح Authentication في Firebase Console واضغط Get started.';
  }
  if (code === 'auth/network-request-failed') {
    return 'تعذر الاتصال بخادم المصادقة. تأكد من اتصال الإنترنت ثم حاول مرة أخرى.';
  }
  if (code === 'auth/account-exists-with-different-credential') {
    return 'هذا البريد مسجّل بطريقة دخول مختلفة. سجّل الدخول بالطريقة الأصلية أولاً.';
  }
  if (code) {
    return `${fallback} (${code})`;
  }
  return fallback;
}

