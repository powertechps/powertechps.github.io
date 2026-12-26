// ملف api.js - مسؤول عن التواصل مع قاعدة البيانات (Google Sheets)

const STORE_BROWSER_CACHE_TTL_MS = 3 * 60 * 1000; // 3 دقائق
const STORE_CACHE_KEYS = {
    products: 'pt_cache_products',
    categories: 'pt_cache_categories',
    highlights: 'pt_cache_highlights'
};

function getBrowserCache(key) {
    try {
        const raw = sessionStorage.getItem(key);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed.expiresAt !== 'number' || Date.now() > parsed.expiresAt) {
            sessionStorage.removeItem(key);
            return null;
        }
        return parsed.data;
    } catch (e) {
        return null;
    }
}

function setBrowserCache(key, data, ttlMs = STORE_BROWSER_CACHE_TTL_MS) {
    try {
        sessionStorage.setItem(key, JSON.stringify({
            expiresAt: Date.now() + ttlMs,
            data: data
        }));
    } catch (e) {
        // تجاهل امتلاء أو تعطيل sessionStorage
    }
}

function clearStoreBrowserCache() {
    try {
        Object.values(STORE_CACHE_KEYS).forEach(k => sessionStorage.removeItem(k));
    } catch (e) {
        // تجاهل
    }
}

/**
 * دالة موحدة لإرسال طلبات GET إلى Google Apps Script والتحقق من الاستجابة.
 */
async function apiGet(action, extraParams = {}) {
    const baseApiUrl = (typeof getStoreApiUrl === 'function')
        ? getStoreApiUrl()
        : ((typeof CONFIG !== 'undefined' && CONFIG.apiUrl) ? CONFIG.apiUrl : "");

    if (!baseApiUrl) {
        throw new Error("رابط API غير معرف في ملف config.js");
    }

    const url = new URL(baseApiUrl);
    url.searchParams.set('action', action);
    Object.entries(extraParams).forEach(([key, value]) => {
        if (value !== undefined && value !== null) {
            url.searchParams.set(key, String(value));
        }
    });

    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timeoutId = controller ? setTimeout(() => controller.abort(), 15000) : null;

    let response;
    try {
        response = await fetch(url.toString(), {
            method: 'GET',
            redirect: 'follow',
            signal: controller ? controller.signal : undefined
        });
    } catch (err) {
        if (err && err.name === 'AbortError') {
            throw new Error("انتهت مهلة الاتصال بالخادم، يرجى المحاولة مجدداً.");
        }
        throw err;
    } finally {
        if (timeoutId) clearTimeout(timeoutId);
    }

    if (!response.ok) {
        throw new Error(`فشل الاتصال بالخادم (${response.status})`);
    }

    const data = await response.json();
    if (data && data.ok === false) {
        throw new Error(data.error || "خطأ من Google Apps Script");
    }

    return data;
}

async function fetchProducts(options = {}) {
    try {
        window.lastApiError = null;
        if (!options.forceRefresh) {
            const cached = getBrowserCache(STORE_CACHE_KEYS.products);
            if (Array.isArray(cached) && cached.length > 0) {
                return cached;
            }
        }

        const data = await apiGet('products');

        let list = [];
        if (Array.isArray(data)) list = data;
        else if (data && Array.isArray(data.data)) list = data.data;
        else if (data && Array.isArray(data.products)) list = data.products;

        if (list.length > 0) {
            setBrowserCache(STORE_CACHE_KEYS.products, list);
        }
        return list;
    } catch (error) {
        window.lastApiError = error.message || "تعذر الاتصال بالخادم";
        console.error("حدث خطأ أثناء جلب المنتجات:", error);
        return [];
    }
}

async function fetchCategories(options = {}) {
    try {
        if (!options.forceRefresh) {
            const cached = getBrowserCache(STORE_CACHE_KEYS.categories);
            if (Array.isArray(cached)) {
                return cached;
            }
        }

        const data = await apiGet('categories');
        const candidate = Array.isArray(data)
            ? data
            : (data && Array.isArray(data.data) ? data.data : []);

        // التحقق من أن الاستجابة هي تصنيفات وليست منتجات من سكربت قديم
        if (candidate.length > 0 && !("level" in candidate[0] && "name" in candidate[0])) {
            return [];
        }
        setBrowserCache(STORE_CACHE_KEYS.categories, candidate);
        return candidate;
    } catch (error) {
        console.warn("تعذر جلب التصنيفات من Google Sheets:", error);
        return [];
    }
}

async function fetchHighlights(options = {}) {
    try {
        if (!options.forceRefresh) {
            const cached = getBrowserCache(STORE_CACHE_KEYS.highlights);
            if (cached && !Array.isArray(cached)) {
                return cached;
            }
        }

        const data = await apiGet('highlights');
        if (!data || Array.isArray(data)) {
            return { bestSellerIds: [], trendingIds: [] };
        }
        const result = {
            bestSellerIds: Array.isArray(data.bestSellerIds) ? data.bestSellerIds : [],
            trendingIds: Array.isArray(data.trendingIds) ? data.trendingIds : []
        };
        setBrowserCache(STORE_CACHE_KEYS.highlights, result);
        return result;
    } catch (error) {
        console.warn("تعذر جلب المنتجات المميزة:", error);
        return { bestSellerIds: [], trendingIds: [] };
    }
}