// ============================================================
// admin-orders.js - إدارة الطلبات المؤرشفة ومتابعة الحالات
// ============================================================

const ORDER_STATUS_META = {
    "جديد": { badge: "bg-primary", label: "جديد" },
    "قيد التجهيز": { badge: "bg-warning text-dark", label: "قيد التجهيز" },
    "تم الشحن": { badge: "bg-info text-dark", label: "تم الشحن" },
    "مكتمل": { badge: "bg-success", label: "مكتمل" },
    "ملغي": { badge: "bg-danger", label: "ملغي" }
};

function initOrdersModule() {
    document.getElementById("orderSearchInput")?.addEventListener("input", renderOrdersTable);
    document.getElementById("orderFilterStatus")?.addEventListener("change", renderOrdersTable);
    document.getElementById("orderDetailsForm")?.addEventListener("submit", handleOrderDetailsSave);
}

function parseOrderItems(itemsRaw) {
    if (Array.isArray(itemsRaw)) return itemsRaw;
    if (!itemsRaw) return [];
    try {
        const parsed = JSON.parse(itemsRaw);
        return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
        return [];
    }
}

function formatOrderDate(isoStr) {
    if (!isoStr) return "-";
    const d = new Date(isoStr);
    if (isNaN(d.getTime())) return String(isoStr);
    return d.toLocaleString("ar-EG", {
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit"
    });
}

function renderOrdersTable() {
    const tbody = document.getElementById("ordersTableBody");
    const summaryEl = document.getElementById("ordersFilterSummary");
    if (!tbody) return;

    const term = (document.getElementById("orderSearchInput")?.value || "").trim().toLowerCase();
    const statusFilter = document.getElementById("orderFilterStatus")?.value || "";

    // عرض أحدث الطلبات أولاً
    const sorted = [...adminState.orders].sort((a, b) => {
        return String(b.createdAt || "").localeCompare(String(a.createdAt || ""));
    });

    const filtered = sorted.filter(o => {
        if (statusFilter && String(o.status || "جديد").trim() !== statusFilter) return false;
        if (term) {
            const hay = `${o.orderId} ${o.customerName} ${o.customerPhone} ${o.customerAddress} ${o.itemsSummary} ${o.notes}`.toLowerCase();
            if (!hay.includes(term)) return false;
        }
        return true;
    });

    if (summaryEl) {
        summaryEl.textContent = `عرض ${filtered.length} من أصل ${adminState.orders.length} طلب`;
    }

    if (filtered.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="7" class="text-center py-5 text-muted">
                    <i class="fas fa-receipt fa-2x mb-2 d-block"></i>
                    لا توجد طلبات مؤرشفة مطابقة حالياً.
                </td>
            </tr>`;
        return;
    }

    const statusOptions = Object.keys(ORDER_STATUS_META);

    tbody.innerHTML = filtered.map(order => {
        const status = String(order.status || "جديد").trim();
        const meta = ORDER_STATUS_META[status] || { badge: "bg-secondary", label: status };
        const items = parseOrderItems(order.itemsJson);
        const totalQty = items.reduce((sum, it) => sum + (Number(it.quantity) || 1), 0);
        const currency = order.currency || getCurrencySymbol();
        const safeId = escapeHtml(order.orderId);

        return `
        <tr>
            <td>
                <div class="fw-bold font-monospace small">${safeId}</div>
                <small class="text-muted">${escapeHtml(formatOrderDate(order.createdAt))}</small>
            </td>
            <td>
                <div class="fw-bold small">${escapeHtml(order.customerName)}</div>
                <div class="small text-muted" dir="ltr" style="text-align:right;">${escapeHtml(order.customerPhone)}</div>
            </td>
            <td class="small text-muted" style="max-width:200px;">
                <div class="text-truncate" title="${escapeHtml(order.customerAddress)}">${escapeHtml(order.customerAddress)}</div>
            </td>
            <td class="small" style="max-width:240px;">
                <div class="text-truncate fw-semibold" title="${escapeHtml(order.itemsSummary)}">${escapeHtml(order.itemsSummary || "-")}</div>
                <small class="text-muted">${items.length} صنف (${totalQty} قطعة)</small>
            </td>
            <td>
                <div class="fw-bold text-primary">${(Number(order.totalAmount) || 0).toFixed(2)} ${escapeHtml(currency)}</div>
                ${order.couponCode ? `<span class="badge bg-success bg-opacity-10 text-success border border-success border-opacity-25 mt-1"><i class="fas fa-ticket-alt me-1"></i>${escapeHtml(order.couponCode)} (-${(Number(order.discountAmount) || 0).toFixed(2)})</span>` : ""}
            </td>
            <td>
                <div class="d-flex align-items-center gap-1">
                    <span class="badge ${meta.badge}">${escapeHtml(meta.label)}</span>
                    <select class="form-select form-select-sm" style="width:auto;" onchange="quickUpdateOrderStatus(${jsArg(order.orderId)}, this.value)">
                        ${statusOptions.map(st => `<option value="${escapeHtml(st)}" ${st === status ? "selected" : ""}>${escapeHtml(st)}</option>`).join("")}
                    </select>
                </div>
            </td>
            <td class="text-center text-nowrap">
                <button type="button" class="btn btn-sm btn-outline-primary rounded-pill" onclick="openOrderDetailsModal(${jsArg(order.orderId)})" title="تفاصيل الطلب">
                    <i class="fas fa-eye"></i>
                </button>
                <button type="button" class="btn btn-sm btn-outline-danger rounded-pill" onclick="confirmDeleteOrder(${jsArg(order.orderId)})" title="حذف">
                    <i class="fas fa-trash"></i>
                </button>
            </td>
        </tr>`;
    }).join("");
}

async function quickUpdateOrderStatus(orderId, newStatus) {
    const order = adminState.orders.find(o => String(o.orderId) === String(orderId));
    if (!order) return;

    try {
        await apiPost("updateOrderStatus", { orderId, status: newStatus });
        order.status = newStatus;
        renderOrdersTable();
        updateSidebarBadges();
        showAdminToast(`تم تحديث حالة الطلب ${orderId} إلى "${newStatus}"`, "success");
    } catch (err) {
        renderOrdersTable();
        showAdminToast("فشل تحديث الحالة: " + err.message, "error");
    }
}

function openOrderDetailsModal(orderId) {
    const order = adminState.orders.find(o => String(o.orderId) === String(orderId));
    if (!order) return;

    const items = parseOrderItems(order.itemsJson);
    const currency = order.currency || getCurrencySymbol();

    document.getElementById("orderModalId").value = order.orderId;
    document.getElementById("orderModalTitle").textContent = `تفاصيل الطلب: ${order.orderId}`;
    document.getElementById("orderDetailCustomer").innerHTML = `
        <div><strong>الاسم:</strong> ${escapeHtml(order.customerName)}</div>
        <div><strong>الجوال:</strong> <span dir="ltr">${escapeHtml(order.customerPhone)}</span></div>
        <div><strong>العنوان:</strong> ${escapeHtml(order.customerAddress)}</div>
        <div><strong>التاريخ:</strong> ${escapeHtml(formatOrderDate(order.createdAt))}</div>
    `;

    const itemsBody = document.getElementById("orderDetailItemsBody");
    if (itemsBody) {
        if (items.length === 0) {
            itemsBody.innerHTML = `<tr><td colspan="4" class="text-center text-muted py-3">${escapeHtml(order.itemsSummary || "لا توجد تفاصيل")}</td></tr>`;
        } else {
            itemsBody.innerHTML = items.map(it => {
                const qty = Number(it.quantity) || 1;
                const price = Number(it.price) || 0;
                const lineTotal = Number(it.lineTotal) || (qty * price);
                const kitNote = it.isKit && Array.isArray(it.kitItems) && it.kitItems.length > 0
                    ? `<div class="small text-muted mt-1">${it.kitItems.map(k => `${Number(k.qty) || 1}× ${escapeHtml(k.name)}`).join("، ")}</div>`
                    : "";
                const pcbSpecs = it.isPcb && it.pcbSpecs && typeof it.pcbSpecs === "object" ? it.pcbSpecs : null;
                const pcbNote = pcbSpecs
                    ? `<div class="small text-muted mt-1">
                        ${pcbSpecs.serviceType ? `الخدمة: <strong>${escapeHtml(pcbSpecs.serviceType)}</strong>` : ""}
                        ${pcbSpecs.layerCount ? ` • الطبقات: ${escapeHtml(pcbSpecs.layerCount)}` : ""}
                        ${pcbSpecs.pcbColor ? ` • اللون: ${escapeHtml(pcbSpecs.pcbColor)}` : ""}
                        ${pcbSpecs.pcbDimensions ? ` • الأبعاد: <strong>${escapeHtml(pcbSpecs.pcbDimensions)}</strong>` : ""}
                       </div>`
                    : "";
                return `
                <tr>
                    <td>
                        <div class="fw-bold small">${escapeHtml(it.name)}</div>
                        ${kitNote}
                        ${pcbNote}
                    </td>
                    <td class="text-center">${qty}</td>
                    <td class="text-center">${price.toFixed(2)} ${escapeHtml(currency)}</td>
                    <td class="text-end fw-bold">${lineTotal.toFixed(2)} ${escapeHtml(currency)}</td>
                </tr>`;
            }).join("");
        }
    }

    const discountRow = document.getElementById("orderDetailDiscountRow");
    if (discountRow) {
        if (order.couponCode) {
            discountRow.classList.remove("d-none");
            document.getElementById("orderDetailCouponBadge").textContent = order.couponCode;
            document.getElementById("orderDetailDiscountAmt").textContent = `-${(Number(order.discountAmount) || 0).toFixed(2)} ${currency}`;
        } else {
            discountRow.classList.add("d-none");
        }
    }

    document.getElementById("orderDetailTotal").textContent = `${(Number(order.totalAmount) || 0).toFixed(2)} ${currency}`;
    document.getElementById("orderDetailStatusSelect").value = order.status || "جديد";
    document.getElementById("orderDetailNotes").value = order.notes || "";

    const waBtn = document.getElementById("btnOrderWhatsAppCustomer");
    if (waBtn) {
        const cleanPhone = String(order.customerPhone || "").replace(/[^\d]/g, "");
        if (cleanPhone) {
            const msg = encodeURIComponent(`مرحباً ${order.customerName}، بخصوص طلبك رقم ${order.orderId} من متجر Power Tech:`);
            waBtn.href = `https://wa.me/${cleanPhone}?text=${msg}`;
            waBtn.classList.remove("disabled");
        } else {
            waBtn.href = "#";
            waBtn.classList.add("disabled");
        }
    }

    bootstrap.Modal.getOrCreateInstance(document.getElementById("orderDetailsModal")).show();
}

async function handleOrderDetailsSave(e) {
    e.preventDefault();
    const orderId = document.getElementById("orderModalId").value.trim();
    const status = document.getElementById("orderDetailStatusSelect").value;
    const notes = document.getElementById("orderDetailNotes").value.trim();
    const btn = document.getElementById("btnSaveOrderDetails");
    const oldHtml = btn.innerHTML;

    btn.disabled = true;
    btn.innerHTML = `<span class="spinner-border spinner-border-sm me-1"></span> جاري الحفظ...`;

    try {
        await apiPost("updateOrderStatus", { orderId, status, notes });
        const order = adminState.orders.find(o => String(o.orderId) === orderId);
        if (order) {
            order.status = status;
            order.notes = notes;
        }
        renderOrdersTable();
        updateSidebarBadges();
        bootstrap.Modal.getOrCreateInstance(document.getElementById("orderDetailsModal")).hide();
        showAdminToast("تم حفظ حالة وملاحظات الطلب بنجاح", "success");
    } catch (err) {
        showAdminToast("فشل الحفظ: " + err.message, "error");
    } finally {
        btn.disabled = false;
        btn.innerHTML = oldHtml;
    }
}

function confirmDeleteOrder(orderId) {
    openConfirmDelete(`هل أنت متأكد من حذف الطلب "${orderId}" من الأرشيف؟`, async () => {
        try {
            await apiPost("deleteOrder", { orderId });
            adminState.orders = adminState.orders.filter(o => String(o.orderId) !== String(orderId));
            renderOrdersTable();
            updateSidebarBadges();
            showAdminToast("تم حذف الطلب من الأرشيف", "success");
        } catch (err) {
            showAdminToast("فشل حذف الطلب: " + err.message, "error");
        }
    });
}

function printOrderInvoice() {
    const orderId = document.getElementById("orderModalId")?.value.trim();
    const order = adminState.orders.find(o => String(o.orderId) === String(orderId));
    if (!order) return;

    const items = parseOrderItems(order.itemsJson);
    const currency = order.currency || getCurrencySymbol();
    const rowsHtml = items.map(it => {
        const qty = Number(it.quantity) || 1;
        const price = Number(it.price) || 0;
        const lineTotal = Number(it.lineTotal) || (qty * price);
        return `
        <tr>
            <td>${escapeHtml(it.name)}</td>
            <td style="text-align:center;">${qty}</td>
            <td style="text-align:center;">${price.toFixed(2)} ${escapeHtml(currency)}</td>
            <td style="text-align:left;font-weight:bold;">${lineTotal.toFixed(2)} ${escapeHtml(currency)}</td>
        </tr>`;
    }).join("");

    const win = window.open("", "_blank", "width=820,height=700");
    if (!win) return;

    win.document.write(`<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
<meta charset="UTF-8">
<title>فاتورة طلب ${escapeHtml(order.orderId)}</title>
<style>
    body { font-family: 'Cairo', Tahoma, Arial, sans-serif; padding: 30px; color: #0f172a; }
    .header { display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #0d6efd; padding-bottom: 15px; margin-bottom: 20px; }
    .header img { height: 48px; }
    .meta { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; background: #f8fafc; padding: 14px; border-radius: 10px; margin-bottom: 20px; font-size: 14px; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 20px; font-size: 14px; }
    th, td { border: 1px solid #cbd5e1; padding: 10px; }
    th { background: #f1f5f9; text-align: right; }
    .totals { text-align: left; font-size: 16px; }
    .totals .grand { font-size: 20px; font-weight: bold; color: #0d6efd; }
    @media print { .no-print { display: none; } }
</style>
</head>
<body>
    <div class="header">
        <div>
            <h2 style="margin:0;color:#0d6efd;">Power Tech Store</h2>
            <small>فاتورة مبيعات إلكترونية</small>
        </div>
        <div style="text-align:left;">
            <div><strong>رقم الطلب:</strong> ${escapeHtml(order.orderId)}</div>
            <div><strong>التاريخ:</strong> ${escapeHtml(formatOrderDate(order.createdAt))}</div>
        </div>
    </div>
    <div class="meta">
        <div><strong>العميل:</strong> ${escapeHtml(order.customerName)}</div>
        <div><strong>الجوال:</strong> ${escapeHtml(order.customerPhone)}</div>
        <div><strong>العنوان:</strong> ${escapeHtml(order.customerAddress)}</div>
        <div><strong>الحالة:</strong> ${escapeHtml(order.status || "جديد")}</div>
    </div>
    <table>
        <thead>
            <tr>
                <th>المنتج / الحقيبة</th>
                <th style="text-align:center;">الكمية</th>
                <th style="text-align:center;">سعر الوحدة</th>
                <th style="text-align:left;">الإجمالي</th>
            </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
    </table>
    <div class="totals">
        ${order.couponCode ? `<div>كود الخصم (${escapeHtml(order.couponCode)}): -${(Number(order.discountAmount) || 0).toFixed(2)} ${escapeHtml(currency)}</div>` : ""}
        <div class="grand">الإجمالي النهائي: ${(Number(order.totalAmount) || 0).toFixed(2)} ${escapeHtml(currency)}</div>
    </div>
    <div class="no-print" style="margin-top:25px;text-align:center;">
        <button onclick="window.print()" style="padding:10px 28px;background:#0d6efd;color:#fff;border:none;border-radius:999px;font-size:15px;cursor:pointer;">طباعة الفاتورة</button>
    </div>
</body>
</html>`);
    win.document.close();
}
