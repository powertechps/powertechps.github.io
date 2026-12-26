// هذا الملف يحتوي على المتغيرات الثابتة التي قد نحتاج تغييرها من مكان واحد
const CONFIG = {
    whatsappNumber: "970567900922",
    whatsappDefaultMessage: "مرحباً! لدي استفسار بخصوص منتجاتكم.",
    currency: "₪",
    currencyLabel: "شيكل",
    apiUrl: "https://script.google.com/macros/s/AKfycbylems6tNTuwSP8Q0nelQ3X3NgKxiPKvBjvN3a0f4Hl7hq8kzE23Hw0Pn2cZ2pnyPRQcw/exec"
};

/**
 * تنظيف النصوص قبل إدراجها داخل HTML لمنع كسر الواجهة أو XSS.
 */
function escapeHtml(value) {
    if (value === null || value === undefined) return "";
    return String(value)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

/**
 * ترميز وسيط نصي للاستخدام الآمن داخل سمات onclick في HTML.
 */
function escapeJsArg(value) {
    return escapeHtml(JSON.stringify(String(value ?? "")));
}

/**
 * إرجاع رمز العملة أو اسمها بشكل موحد من CONFIG.
 */
function getCurrencySymbol() {
    return (typeof CONFIG !== 'undefined' && CONFIG.currency) ? CONFIG.currency : '₪';
}

function getCurrencyLabel() {
    return (typeof CONFIG !== 'undefined' && CONFIG.currencyLabel) ? CONFIG.currencyLabel : 'شيكل';
}

const STORE_PLACEHOLDER_IMAGE = "data:image/svg+xml;charset=UTF-8," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300" viewBox="0 0 300 300"><rect width="300" height="300" fill="#f1f5f9"/><text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" fill="#64748b" font-family="sans-serif" font-size="20" font-weight="bold">Power Tech</text></svg>');

/**
 * التحقق من أن رابط الصورة آمن (https/http/data:image أو مسار نسبي).
 */
function sanitizeImageUrl(url, fallback = STORE_PLACEHOLDER_IMAGE) {
    const raw = String(url || "").trim();
    if (!raw) return fallback;
    if (/^https?:\/\//i.test(raw)) return raw;
    if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(raw)) return raw;
    if (/^(\.?\.?\/|assets\/)/i.test(raw) && !/^\/\//.test(raw)) return raw;
    return fallback;
}

/**
 * التحقق من أن رابط API يتبع لنطاق Google Apps Script المعتمد.
 */
function isTrustedAppsScriptUrl(url) {
    try {
        const parsed = new URL(String(url || "").trim());
        return parsed.protocol === "https:" && (
            parsed.hostname === "script.google.com" ||
            parsed.hostname === "script.googleusercontent.com"
        );
    } catch (e) {
        return false;
    }
}

/**
 * إرجاع رابط API المعتمد للمتجر (يدعم الرابط المحفوظ في إعدادات الإدارة أو الافتراضي في CONFIG).
 */
function getStoreApiUrl() {
    try {
        const adminSaved = JSON.parse(localStorage.getItem("powerTechAdminSettings")) || {};
        if (adminSaved.apiUrl && isTrustedAppsScriptUrl(adminSaved.apiUrl)) {
            return String(adminSaved.apiUrl).trim();
        }
    } catch (e) {
        // تجاهل خطأ قراءة localStorage والاعتماد على CONFIG
    }
    return (typeof CONFIG !== "undefined" && CONFIG.apiUrl) ? String(CONFIG.apiUrl).trim() : "";
}

/**
 * فتح محادثة واتساب مع المتجر باستخدام الرقم والرسالة من CONFIG.
 */
function openWhatsApp(customMessage) {
    const text = encodeURIComponent(customMessage || CONFIG.whatsappDefaultMessage);
    const url = `https://wa.me/${CONFIG.whatsappNumber}?text=${text}`;
    window.open(url, '_blank', 'noopener,noreferrer');
}

/**
 * نسخ نص إلى الحافظة مع بديل متوافق مع HTTP و file://.
 */
async function copyTextToClipboard(text) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        try {
            await navigator.clipboard.writeText(text);
            return true;
        } catch (e) {
            // المتابعة بالطريقة البديلة
        }
    }
    try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.top = '-9999px';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        ta.setSelectionRange(0, text.length);
        const ok = document.execCommand('copy');
        document.body.removeChild(ta);
        return Boolean(ok);
    } catch (e) {
        return false;
    }
}

/**
 * مشاركة ذكية موحدة للمنتجات والحقائب التعليمية مع نسخ تلقائي عند تعذر Web Share API.
 */
async function smartShare({ title, text, url, successMessage }) {
    const shareUrl = url || window.location.href;
    const shareTitle = title || document.title;
    const shareText = text || '';
    const canNativeShare = typeof navigator.share === 'function' && /^https?:/i.test(shareUrl);

    if (canNativeShare) {
        try {
            await navigator.share({ title: shareTitle, text: shareText, url: shareUrl });
            return;
        } catch (err) {
            if (err && err.name === 'AbortError') return;
        }
    }

    const copied = await copyTextToClipboard(`${shareText}${shareUrl}`);
    if (copied) {
        if (typeof showToast === 'function') {
            showToast(successMessage || "تم نسخ الرابط والتفاصيل للحافظة! ✅", "success");
        } else {
            alert(successMessage || "تم نسخ الرابط والتفاصيل للحافظة!");
        }
    } else {
        window.prompt("انسخ الرابط التالي لمشاركته:", shareUrl);
    }
}