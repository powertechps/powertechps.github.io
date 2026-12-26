// ==========================================
// ملف cart.js - مدير سلة المشتريات
// ==========================================

// تهيئة السلة عند تحميل الصفحة (تحديث العداد)
document.addEventListener('DOMContentLoaded', () => {
    updateCartBadge();
});

// 1. جلب السلة من الذاكرة
function getCart() {
    try {
        return JSON.parse(localStorage.getItem('techCart')) || [];
    } catch (e) {
        console.error('تعذر قراءة بيانات السلة من الذاكرة:', e);
        return [];
    }
}

// 2. حفظ السلة في الذاكرة
function saveCart(cart) {
    try {
        localStorage.setItem('techCart', JSON.stringify(cart));
    } catch (e) {
        console.error('تعذر حفظ السلة في الذاكرة:', e);
    }
    updateCartBadge(); // تحديث الأيقونة الحمراء الصغيرة
}

/**
 * تطبيع بيانات المنتج سواء جاءت من Google Sheets (allProducts) أو من data-product في HTML.
 */
function resolveCartProduct(productOrElement) {
    let raw = null;

    if (typeof HTMLElement !== 'undefined' && productOrElement instanceof HTMLElement) {
        const card = productOrElement.closest('[data-product]');
        if (!card) return null;
        try {
            raw = JSON.parse(card.getAttribute('data-product'));
        } catch (e) {
            console.error('صيغة data-product غير صالحة:', e);
            return null;
        }
    } else if (typeof productOrElement === 'object' && productOrElement !== null) {
        raw = productOrElement;
    } else if (typeof allProducts !== 'undefined' && Array.isArray(allProducts)) {
        raw = allProducts.find(p => String(p.id).trim() === String(productOrElement).trim());
    }

    if (!raw) return null;

    const fallbackImg = (typeof STORE_PLACEHOLDER_IMAGE !== 'undefined') ? STORE_PLACEHOLDER_IMAGE : '';
    const rawImg = raw.image || raw['رابط الصورة'] || '';
    const safeImg = (typeof sanitizeImageUrl === 'function') ? sanitizeImageUrl(rawImg, fallbackImg) : (rawImg || fallbackImg);

    return {
        id: raw.id || raw['الكود'] || raw.code,
        name: raw.name || raw['الإسم'] || raw['الاسم'] || 'منتج',
        price: Number(raw.price !== undefined ? raw.price : raw['السعر']) || 0,
        image: safeImg,
        stock: Number(raw.stock !== undefined ? raw.stock : raw['الكمية']) || 0,
        isKit: Boolean(raw.isKit),
        isModified: Boolean(raw.isModified),
        kitItems: Array.isArray(raw.kitItems) ? raw.kitItems : null,
        kitSummary: raw.kitSummary ? String(raw.kitSummary) : ''
    };
}

// 3. إضافة منتج للسلة (يدعم تمرير productId أو عنصر DOM عبر this أو كائن منتج، مع كمية اختيارية)
function addToCart(productOrElement, quantityToAdd = 1) {
    const product = resolveCartProduct(productOrElement);
    if (!product || !product.id) return;

    if (product.stock <= 0) {
        showToast('عذراً، هذا المنتج غير متوفر في المخزون حالياً 🚫', 'error');
        return;
    }

    const qty = Math.max(1, parseInt(quantityToAdd, 10) || 1);
    let cart = getCart();
    const existingItem = cart.find(item => String(item.id).trim() === String(product.id).trim());

    if (existingItem) {
        const availableToAdd = product.stock - existingItem.quantity;
        if (availableToAdd <= 0) {
            showToast(`عذراً، لقد وصلت للحد الأقصى من المخزون المتاح 🚫`, 'error');
            return;
        }
        if (qty > availableToAdd) {
            showToast(`عذراً، المتبقي المتاح للإضافة من [ ${product.name} ] هو ${availableToAdd} فقط 🚫`, 'error');
            return;
        }

        existingItem.quantity += qty;
        existingItem.maxStock = product.stock;
        const msg = qty === 1
            ? `تمت زيادة كمية [ ${product.name} ] في السلة 🛒`
            : `تمت إضافة ${qty} × [ ${product.name} ] إلى السلة 🛒`;
        showToast(msg, 'success');
    } else {
        if (qty > product.stock) {
            showToast(`عذراً، الكمية المتوفرة في المخزون هي ${product.stock} فقط 🚫`, 'error');
            return;
        }

        const cartItem = {
            id: product.id,
            name: product.name,
            price: product.price,
            image: product.image,
            quantity: qty,
            maxStock: product.stock
        };
        if (product.isKit) {
            cartItem.isKit = true;
            cartItem.isModified = product.isModified;
            cartItem.kitItems = product.kitItems || [];
            cartItem.kitSummary = product.kitSummary || '';
        }
        cart.push(cartItem);
        const msg = qty === 1
            ? `تمت إضافة [ ${product.name} ] للسلة بنجاح ✅`
            : `تمت إضافة ${qty} × [ ${product.name} ] للسلة بنجاح ✅`;
        showToast(msg, 'success');
    }

    saveCart(cart);
}

// 4. تحديث عداد السلة 
function updateCartBadge() {
    const cart = getCart();
    // حساب إجمالي عدد القطع
    const totalItems = cart.reduce((sum, item) => sum + (Number(item.quantity) || 0), 0);
    
    // ⚠️ التعديل تم هنا: جعلنا الكود يبحث عن floating-cart-badge الخاص بك
    const badge = document.getElementById('floating-cart-badge');
    
    if (badge) {
        badge.innerText = totalItems;
        // إظهار العداد فقط إذا كان هناك منتجات
        badge.style.display = totalItems > 0 ? 'inline-block' : 'none';
    }
}

// 5. نظام الإشعارات الأنيق (Toast) بدلاً من الـ Alert المزعج
function showToast(message, type = 'success') {
    // إنشاء عنصر الإشعار
    const toast = document.createElement('div');
    toast.className = `custom-toast ${type}`;
    toast.innerText = message;
    
    document.body.appendChild(toast);
    
    // إظهاره بحركة ناعمة
    setTimeout(() => toast.classList.add('show'), 50);
    
    // إخفاؤه وحذفه بعد 3 ثوانٍ
    setTimeout(() => {
        toast.classList.remove('show');
        setTimeout(() => toast.remove(), 300);
    }, 3000);
}