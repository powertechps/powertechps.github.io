// ============================================================
// admin-api.js - جسر الاتصال مع Google Apps Script و Google Drive
// ============================================================

const ADMIN_STORAGE_KEY = "powerTechAdminSettings";
const ADMIN_SESSION_PIN_KEY = "powerTechAdminSessionPin";

function getDefaultApiUrl() {
    return (typeof CONFIG !== "undefined" && CONFIG.apiUrl) ? CONFIG.apiUrl : "";
}

function getAdminSettings() {
    let saved = {};
    try {
        saved = JSON.parse(localStorage.getItem(ADMIN_STORAGE_KEY)) || {};
    } catch (e) {
        saved = {};
    }

    let sessionPin = "";
    try {
        sessionPin = sessionStorage.getItem(ADMIN_SESSION_PIN_KEY) || "";
        // ترحيل الرمز القديم من localStorage إلى sessionStorage لمرة واحدة وإزالته من التخزين الدائم
        if (!sessionPin && saved.adminPin) {
            sessionPin = String(saved.adminPin);
            sessionStorage.setItem(ADMIN_SESSION_PIN_KEY, sessionPin);
            localStorage.setItem(ADMIN_STORAGE_KEY, JSON.stringify({
                apiUrl: saved.apiUrl || getDefaultApiUrl()
            }));
        }
    } catch (e) {
        sessionPin = saved.adminPin || "";
    }

    return {
        apiUrl: saved.apiUrl || getDefaultApiUrl(),
        adminPin: sessionPin
    };
}

function saveAdminSettings(settings) {
    const cleanUrl = String(settings.apiUrl || "").trim();
    const cleanPin = String(settings.adminPin || "");

    if (cleanUrl && typeof isTrustedAppsScriptUrl === "function" && !isTrustedAppsScriptUrl(cleanUrl)) {
        throw new Error("رابط API غير صالح. يجب أن يبدأ بـ https://script.google.com/ أو https://script.googleusercontent.com/");
    }

    localStorage.setItem(ADMIN_STORAGE_KEY, JSON.stringify({
        apiUrl: cleanUrl
    }));

    try {
        if (cleanPin) {
            sessionStorage.setItem(ADMIN_SESSION_PIN_KEY, cleanPin);
        } else {
            sessionStorage.removeItem(ADMIN_SESSION_PIN_KEY);
        }
    } catch (e) {
        // تجاهل إذا كان sessionStorage غير متاح
    }
}

function setAdminSessionPin(pin) {
    const cleanPin = String(pin || "");
    try {
        if (cleanPin) {
            sessionStorage.setItem(ADMIN_SESSION_PIN_KEY, cleanPin);
        } else {
            sessionStorage.removeItem(ADMIN_SESSION_PIN_KEY);
        }
    } catch (e) {
        // تجاهل
    }
}

function clearAdminSessionPin() {
    try {
        sessionStorage.removeItem(ADMIN_SESSION_PIN_KEY);
    } catch (e) {
        // تجاهل
    }
    try {
        const saved = JSON.parse(localStorage.getItem(ADMIN_STORAGE_KEY)) || {};
        if ("adminPin" in saved) {
            delete saved.adminPin;
            localStorage.setItem(ADMIN_STORAGE_KEY, JSON.stringify(saved));
        }
    } catch (e) {
        // تجاهل
    }
}

function resetAdminApiUrl() {
    const current = getAdminSettings();
    current.apiUrl = getDefaultApiUrl();
    saveAdminSettings(current);
    return current.apiUrl;
}

async function fetchAllAdminData() {
    return await apiPost("all");
}

async function apiGet(action, params = {}) {
    const { apiUrl } = getAdminSettings();
    if (!apiUrl) {
        throw new Error("رابط Google Apps Script غير مهيأ في الإعدادات.");
    }

    const url = new URL(apiUrl);
    if (action) url.searchParams.set("action", action);
    Object.keys(params).forEach(k => {
        if (params[k] !== undefined && params[k] !== null && params[k] !== "") {
            url.searchParams.set(k, params[k]);
        }
    });

    const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timeoutId = controller ? setTimeout(() => controller.abort(), 20000) : null;
    let response;
    try {
        response = await fetch(url.toString(), {
            method: "GET",
            redirect: "follow",
            signal: controller ? controller.signal : undefined
        });
    } finally {
        if (timeoutId) clearTimeout(timeoutId);
    }

    if (!response.ok) {
        throw new Error(`فشل الاتصال بالخادم (${response.status})`);
    }

    const data = await response.json();
    if (data && data.ok === false) {
        throw new Error(data.error || "حدث خطأ من Google Apps Script");
    }
    return data;
}

async function apiPost(action, payload = {}) {
    const { apiUrl, adminPin } = getAdminSettings();
    if (!apiUrl) {
        throw new Error("رابط Google Apps Script غير مهيأ في الإعدادات.");
    }

    const body = Object.assign({}, payload, {
        action: action,
        pin: adminPin || ""
    });

    // استخدام text/plain يتجنب طلب CORS Preflight غير المدعوم في Apps Script
    const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timeoutId = controller ? setTimeout(() => controller.abort(), 25000) : null;
    let response;
    try {
        response = await fetch(apiUrl, {
            method: "POST",
            redirect: "follow",
            headers: {
                "Content-Type": "text/plain;charset=utf-8"
            },
            body: JSON.stringify(body),
            signal: controller ? controller.signal : undefined
        });
    } catch (err) {
        if (err && err.name === "AbortError") {
            throw new Error("انتهت مهلة الاتصال بالخادم، يرجى المحاولة مجدداً.");
        }
        throw err;
    } finally {
        if (timeoutId) clearTimeout(timeoutId);
    }

    if (!response.ok) {
        throw new Error(`فشل إرسال الطلب (${response.status})`);
    }

    const data = await response.json();
    if (!data || data.ok === false) {
        const err = new Error((data && data.error) || "فشلت العملية في Google Apps Script. تأكد من نشر Code.gs الجديد.");
        if (data && data.details) err.details = data.details;
        throw err;
    }
    return data;
}

/**
 * قراءة ملف صورة وضغطه اختيارياً إذا كان كبيراً قبل إرساله إلى Google Drive.
 */
function prepareImageBase64(file, maxDimension = 1200, quality = 0.86) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error("تعذر قراءة ملف الصورة."));
        reader.onload = () => {
            const dataUrl = reader.result;
            // تمرير SVG أو الصور الصغيرة كما هي
            if (file.type === "image/svg+xml" || file.size < 250 * 1024) {
                resolve({ base64: dataUrl, mimeType: file.type || "image/png" });
                return;
            }

            const img = new Image();
            img.onerror = () => resolve({ base64: dataUrl, mimeType: file.type || "image/jpeg" });
            img.onload = () => {
                let { width, height } = img;
                if (width <= maxDimension && height <= maxDimension) {
                    resolve({ base64: dataUrl, mimeType: file.type || "image/jpeg" });
                    return;
                }
                const ratio = Math.min(maxDimension / width, maxDimension / height);
                width = Math.round(width * ratio);
                height = Math.round(height * ratio);

                const canvas = document.createElement("canvas");
                canvas.width = width;
                canvas.height = height;
                const ctx = canvas.getContext("2d");
                ctx.drawImage(img, 0, 0, width, height);

                const outType = file.type === "image/png" ? "image/png" : "image/jpeg";
                const compressed = canvas.toDataURL(outType, quality);
                resolve({ base64: compressed, mimeType: outType });
            };
            img.src = dataUrl;
        };
        reader.readAsDataURL(file);
    });
}

async function uploadImageToDrive(file) {
    const { base64, mimeType } = await prepareImageBase64(file);
    const res = await apiPost("uploadImage", {
        fileName: file.name || `powertech_${Date.now()}.png`,
        mimeType: mimeType,
        base64: base64
    });
    return res.url;
}
