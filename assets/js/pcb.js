// ==========================================
// pcb.js - إدارة طلبات PCB، أرشفتها في لوحة التحكم، وإرسالها عبر واتساب
// ==========================================
document.addEventListener('DOMContentLoaded', () => {
    initPcbServiceCards();
    initPcbLiveSummary();

    const form = document.getElementById('pcbOrderForm');
    if (form) {
        form.addEventListener('submit', handlePcbOrderSubmit);
    }
});

function initPcbServiceCards() {
    const cards = document.querySelectorAll('#pcbServiceCards .pcb-service-option');
    const hiddenInput = document.getElementById('serviceType');
    cards.forEach(card => {
        card.addEventListener('click', () => {
            cards.forEach(c => c.classList.remove('active'));
            card.classList.add('active');
            const radio = card.querySelector('input[type="radio"]');
            if (radio) {
                radio.checked = true;
                if (hiddenInput) hiddenInput.value = radio.value;
            }
            updatePcbLiveSummary();
        });
    });
}

function initPcbLiveSummary() {
    document.getElementById('pcbDimensions')?.addEventListener('input', updatePcbLiveSummary);
    document.getElementById('pcbQuantity')?.addEventListener('input', updatePcbLiveSummary);
    updatePcbLiveSummary();
}

function updatePcbLiveSummary() {
    const serviceType = document.getElementById('serviceType')?.value || 'طباعة فقط';
    const dims = document.getElementById('pcbDimensions')?.value.trim() || '';
    const qty = Number(document.getElementById('pcbQuantity')?.value) || 1;

    const elService = document.getElementById('summaryServiceType');
    const elDims = document.getElementById('summaryDimensions');
    const elQty = document.getElementById('summaryQuantity');

    if (elService) elService.textContent = serviceType;
    if (elDims) elDims.textContent = dims || 'غير محددة بعد';
    if (elQty) elQty.textContent = `${qty} قطعة`;
}

function notifyPcbError(msg) {
    if (typeof showToast === 'function') {
        showToast(msg, 'error');
    } else {
        alert(msg);
    }
}

async function handlePcbOrderSubmit(e) {
    e.preventDefault();

    const serviceType = document.getElementById('serviceType').value;
    const layerCount = document.getElementById('layerCount').value;
    const pcbColor = document.getElementById('pcbColor').value;
    const pcbDimensionsInput = document.getElementById('pcbDimensions');
    const pcbQuantityInput = document.getElementById('pcbQuantity');
    const pcbDimensions = pcbDimensionsInput.value.trim();
    const rawQty = pcbQuantityInput.value.trim();
    const pcbQuantity = Number(rawQty);
    const pcbNotes = document.getElementById('pcbNotes').value.trim();

    const custNameInput = document.getElementById('pcbCustName');
    const custPhoneInput = document.getElementById('pcbCustPhone');
    const custAddressInput = document.getElementById('pcbCustAddress');
    const custName = custNameInput.value.trim();
    const custPhone = custPhoneInput.value.trim();
    const custAddress = custAddressInput.value.trim();

    if (!pcbDimensions) {
        notifyPcbError("يرجى إدخال الأبعاد التقريبية المطلوبة قبل الإرسال.");
        pcbDimensionsInput.focus();
        return;
    }

    if (!rawQty || !Number.isInteger(pcbQuantity) || pcbQuantity < 1) {
        notifyPcbError("يرجى إدخال كمية صحيحة (1 على الأقل).");
        pcbQuantityInput.focus();
        return;
    }

    if (!custName || !custPhone || !custAddress) {
        notifyPcbError("يرجى تعبئة الاسم ورقم الجوال والعنوان لتسجيل الطلب.");
        if (!custName) custNameInput.focus();
        else if (!custPhone) custPhoneInput.focus();
        else custAddressInput.focus();
        return;
    }

    const btnSubmit = document.getElementById('btnPcbSubmit');
    const statusBox = document.getElementById('pcbOrderStatus');
    const oldHtml = btnSubmit.innerHTML;

    btnSubmit.disabled = true;
    btnSubmit.innerHTML = `<span class="spinner-border spinner-border-sm me-2"></span> جاري تسجيل الطلب في النظام...`;
    if (statusBox) statusBox.classList.add('d-none');

    const currency = typeof getCurrencySymbol === 'function' ? getCurrencySymbol() : '₪';
    const endpoint = typeof getStoreApiUrl === 'function' ? getStoreApiUrl() : '';
    let orderId = '';
    let archivedInSheet = false;

    const pcbItemPayload = {
        id: `PCB-${serviceType === 'تصميم فقط' ? 'DESIGN' : (serviceType === 'تصميم وطباعة' ? 'FULL' : 'PRINT')}`,
        name: `خدمة PCB (${serviceType}) — ${pcbDimensions}`,
        quantity: pcbQuantity,
        price: 0,
        isPcb: true,
        pcbSpecs: {
            serviceType,
            layerCount,
            pcbColor,
            pcbDimensions
        }
    };

    const fullNotes = [
        `خدمة PCB: ${serviceType}`,
        `الطبقات: ${layerCount}`,
        `اللون: ${pcbColor}`,
        `الأبعاد: ${pcbDimensions}`,
        pcbNotes ? `ملاحظات العميل: ${pcbNotes}` : ''
    ].filter(Boolean).join(' | ');

    if (endpoint) {
        try {
            const res = await fetch(endpoint, {
                method: 'POST',
                redirect: 'follow',
                headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                body: JSON.stringify({
                    action: 'createOrder',
                    customer: { name: custName, phone: custPhone, address: custAddress },
                    notes: fullNotes,
                    items: [pcbItemPayload],
                    currency: currency
                })
            });

            if (res.ok) {
                const data = await res.json();
                if (data && data.ok && data.order) {
                    orderId = data.order.orderId || '';
                    archivedInSheet = true;
                    if (orderId) {
                        try {
                            const recent = JSON.parse(localStorage.getItem('powerTechRecentOrders')) || [];
                            const filtered = recent.filter(r => r.orderId !== orderId);
                            filtered.unshift({ orderId, phone: custPhone, date: new Date().toISOString() });
                            localStorage.setItem('powerTechRecentOrders', JSON.stringify(filtered.slice(0, 5)));
                        } catch (errStorage) {}
                    }
                } else if (data && data.ok === false) {
                    notifyPcbError(data.error || 'تعذر تسجيل الطلب في الخادم.');
                    btnSubmit.disabled = false;
                    btnSubmit.innerHTML = oldHtml;
                    return;
                }
            }
        } catch (err) {
            console.warn('تعذر الاتصال بالخادم لأرشفة طلب PCB:', err);
            notifyPcbError('تعذر الاتصال بالخادم لتسجيل الطلب. يرجى المحاولة مجدداً.');
            btnSubmit.disabled = false;
            btnSubmit.innerHTML = oldHtml;
            return;
        }
    }

    btnSubmit.disabled = false;
    btnSubmit.innerHTML = oldHtml;

    const phoneNumber = (typeof CONFIG !== 'undefined' && CONFIG.whatsappNumber)
        ? CONFIG.whatsappNumber
        : "970567900922";

    let message = `*⚙️ طلب خدمات PCB جديد — Power Tech*\n`;
    if (orderId) message += `*🆔 رقم الطلب:* ${orderId}\n`;
    message += `━━━━━━━━━━━━━━━━━━━━\n`;
    message += `*🔹 نوع الخدمة:* ${serviceType}\n`;
    message += `*🔹 عدد الطبقات:* ${layerCount} (طبقة واحدة)\n`;
    message += `*🔹 لون اللوحة:* ${pcbColor}\n`;
    message += `*🔹 الأبعاد:* ${pcbDimensions}\n`;
    message += `*🔹 الكمية:* ${pcbQuantity} قطع\n`;
    if (pcbNotes) {
        message += `\n*📝 ملاحظات إضافية:*\n${pcbNotes}\n`;
    }
    message += `━━━━━━━━━━━━━━━━━━━━\n`;
    message += `*👤 بيانات العميل:*\n`;
    message += `• الاسم: ${custName}\n`;
    message += `• الجوال: ${custPhone}\n`;
    message += `• العنوان: ${custAddress}\n`;
    message += `\n*-- (سأقوم بإرفاق ملفات المخطط / Gerber هنا) --*`;

    const whatsappUrl = `https://wa.me/${phoneNumber}?text=${encodeURIComponent(message)}`;
    const win = window.open(whatsappUrl, '_blank');

    if (statusBox) {
        statusBox.classList.remove('d-none');
        statusBox.innerHTML = `
            <div class="alert ${archivedInSheet ? 'alert-success' : 'alert-warning'} mb-0 small">
                ${orderId ? `<div class="fw-bold mb-1">تم تسجيل طلب PCB في النظام! رقم الطلب: <span class="font-monospace">${escapeHtml(orderId)}</span></div>` : `<div class="fw-bold mb-1">تم تجهيز طلب PCB لإرساله عبر واتساب!</div>`}
                <p class="mb-2">${win ? 'تم فتح محادثة واتساب لإرسال ملفات التصميم/الطباعة.' : 'حظر المتصفح فتح واتساب تلقائياً، اضغط الزر أدناه للمتابعة:'}</p>
                <a href="${escapeHtml(whatsappUrl)}" target="_blank" class="btn btn-success btn-sm w-100 fw-bold mb-2">
                    <i class="fab fa-whatsapp me-1"></i> فتح محادثة واتساب وإرسال الملفات
                </a>
                ${orderId ? `<a href="track-order.html" class="btn btn-outline-primary btn-sm w-100 fw-bold">متابعة حالة الطلب</a>` : ''}
            </div>`;
    }

    if (archivedInSheet && typeof showToast === 'function') {
        showToast(`تم تسجيل طلب PCB (${orderId}) بنجاح ✅`, 'success');
    }
}
