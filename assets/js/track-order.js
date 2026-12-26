// ============================================================
// track-order.js - تتبع حالة الطلب وتقييم المنتجات بعد الاستلام
// ============================================================

let trackedOrderState = null;

document.addEventListener("DOMContentLoaded", () => {
    const form = document.getElementById("trackOrderForm");
    form?.addEventListener("submit", handleTrackOrderSubmit);
    renderRecentOrders(form);
});

function renderRecentOrders(form) {
    if (!form) return;
    try {
        const recent = JSON.parse(localStorage.getItem("powerTechRecentOrders")) || [];
        if (!Array.isArray(recent) || recent.length === 0) return;

        const wrapper = document.createElement("div");
        wrapper.className = "mt-3 pt-3 border-top";
        wrapper.innerHTML = `<div class="small text-muted mb-2">طلباتك الأخيرة:</div><div class="d-flex flex-wrap gap-2" id="recentOrdersButtons"></div>`;
        form.insertAdjacentElement("afterend", wrapper);

        const btnContainer = wrapper.querySelector("#recentOrdersButtons");
        recent.forEach(item => {
            if (!item || !item.orderId) return;
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "btn btn-sm btn-outline-primary";
            btn.textContent = item.orderId;
            btn.addEventListener("click", () => {
                document.getElementById("trackOrderIdInput").value = item.orderId;
                if (item.phone) {
                    document.getElementById("trackPhoneInput").value = item.phone;
                }
                if (typeof form.requestSubmit === "function") {
                    form.requestSubmit();
                } else {
                    form.dispatchEvent(new Event("submit", { cancelable: true }));
                }
            });
            btnContainer.appendChild(btn);
        });
    } catch (e) {
        // تجاهل أخطاء localStorage
    }
}

async function handleTrackOrderSubmit(e) {
    e.preventDefault();
    const orderId = document.getElementById("trackOrderIdInput").value.trim().toUpperCase();
    const phone = document.getElementById("trackPhoneInput").value.trim();
    const errBox = document.getElementById("trackOrderError");
    const resultBox = document.getElementById("trackOrderResult");
    const btn = document.getElementById("btnTrackOrder");
    const oldHtml = btn.innerHTML;

    errBox.classList.add("d-none");
    resultBox.classList.add("d-none");

    const endpoint = typeof getStoreApiUrl === "function" ? getStoreApiUrl() : "";
    if (!endpoint) return;

    btn.disabled = true;
    btn.innerHTML = `<span class="spinner-border spinner-border-sm"></span>`;

    try {
        const res = await fetch(endpoint, {
            method: "POST",
            redirect: "follow",
            headers: { "Content-Type": "text/plain;charset=utf-8" },
            body: JSON.stringify({ action: "trackOrder", orderId, phone })
        });
        const data = await res.json();
        if (!data || data.ok === false) {
            errBox.textContent = (data && data.error) || "تعذر العثور على الطلب.";
            errBox.classList.remove("d-none");
            return;
        }

        trackedOrderState = {
            order: data.order,
            phone: phone,
            reviewedIds: new Set(data.reviewedProductIds || [])
        };
        renderTrackedOrder();
    } catch (err) {
        errBox.textContent = "حدث خطأ أثناء الاتصال بالخادم.";
        errBox.classList.remove("d-none");
    } finally {
        btn.disabled = false;
        btn.innerHTML = oldHtml;
    }
}

function renderTrackedOrder() {
    const resultBox = document.getElementById("trackOrderResult");
    if (!resultBox || !trackedOrderState) return;

    const { order, reviewedIds } = trackedOrderState;
    const status = String(order.status || "جديد").trim();
    const steps = ["جديد", "قيد التجهيز", "تم الشحن", "مكتمل"];
    const currentIdx = steps.indexOf(status);
    const isCancelled = status === "ملغي";
    const isCompleted = status === "مكتمل";

    const stepsHtml = isCancelled
        ? `<div class="alert alert-danger fw-bold text-center mb-4">هذا الطلب ملغي</div>`
        : `<div class="status-steps mb-4">
            ${steps.map((st, idx) => {
                const cls = idx < currentIdx ? "done" : (idx === currentIdx ? "active" : "");
                const icon = idx < currentIdx ? "fa-check-circle" : (idx === currentIdx ? "fa-spinner" : "fa-circle");
                return `<div class="status-step ${cls}"><i class="fas ${icon} d-block mb-1"></i>${escapeHtml(st)}</div>`;
            }).join("")}
           </div>`;

    const itemsHtml = (order.items || []).map(it => {
        const pid = String(it.id || "").trim();
        const canReview = isCompleted && pid && !it.isKit;
        const alreadyReviewed = reviewedIds.has(pid);

        let reviewArea = "";
        if (canReview) {
            if (alreadyReviewed) {
                reviewArea = `<div class="small text-success fw-bold mt-2"><i class="fas fa-check-circle me-1"></i> تم استلام تقييمك لهذا المنتج</div>`;
            } else {
                const safePid = escapeHtml(pid);
                const jsPid = escapeJsArg(pid);
                const jsName = escapeJsArg(it.name || "");
                reviewArea = `
                <div class="mt-2 p-2 bg-light rounded-3 border" id="reviewBox_${safePid}">
                    <div class="small fw-bold mb-2">قيّم هذا المنتج:</div>
                    <div class="row g-2 align-items-center">
                        <div class="col-sm-3">
                            <select id="revRating_${safePid}" class="form-select form-select-sm">
                                <option value="5">⭐⭐⭐⭐⭐ (5)</option>
                                <option value="4">⭐⭐⭐⭐ (4)</option>
                                <option value="3">⭐⭐⭐ (3)</option>
                                <option value="2">⭐⭐ (2)</option>
                                <option value="1">⭐ (1)</option>
                            </select>
                        </div>
                        <div class="col-sm-6">
                            <input type="text" id="revComment_${safePid}" class="form-control form-control-sm" placeholder="اكتب رأيك وتجربتك (اختياري)...">
                        </div>
                        <div class="col-sm-3">
                            <button type="button" class="btn btn-primary btn-sm w-100 rounded-pill fw-bold" onclick="submitItemReview(${jsPid}, ${jsName}, this)">
                                إرسال التقييم
                            </button>
                        </div>
                    </div>
                </div>`;
            }
        }

        return `
        <div class="py-3 border-bottom">
            <div class="d-flex justify-content-between align-items-center">
                <div>
                    <div class="fw-bold">${escapeHtml(it.name)}</div>
                    <div class="small text-muted">الكمية: ${Number(it.quantity) || 1}</div>
                </div>
                <div class="fw-bold text-primary">${(Number(it.lineTotal) || 0).toFixed(2)} ${escapeHtml(order.currency || "₪")}</div>
            </div>
            ${reviewArea}
        </div>`;
    }).join("");

    resultBox.innerHTML = `
        <div class="d-flex justify-content-between align-items-center flex-wrap gap-2 pb-3 mb-3 border-bottom">
            <div>
                <div class="small text-muted">رقم الطلب</div>
                <h5 class="fw-bold font-monospace mb-0">${escapeHtml(order.orderId)}</h5>
            </div>
            <div class="text-end">
                <div class="small text-muted">الإجمالي النهائي</div>
                <div class="fs-4 fw-bold text-primary">${(Number(order.totalAmount) || 0).toFixed(2)} ${escapeHtml(order.currency || "₪")}</div>
            </div>
        </div>
        ${stepsHtml}
        <h6 class="fw-bold mb-2">المنتجات داخل الطلب</h6>
        <div>${itemsHtml}</div>
    `;
    resultBox.classList.remove("d-none");
}

async function submitItemReview(productId, productName, btnEl) {
    if (!trackedOrderState) return;
    const ratingEl = document.getElementById(`revRating_${productId}`);
    const commentEl = document.getElementById(`revComment_${productId}`);
    const rating = ratingEl ? Number(ratingEl.value) : 5;
    const comment = commentEl ? commentEl.value.trim() : "";

    const endpoint = typeof getStoreApiUrl === "function" ? getStoreApiUrl() : "";
    if (!endpoint) return;

    const oldText = btnEl.innerHTML;
    btnEl.disabled = true;
    btnEl.innerHTML = `...`;

    try {
        const res = await fetch(endpoint, {
            method: "POST",
            redirect: "follow",
            headers: { "Content-Type": "text/plain;charset=utf-8" },
            body: JSON.stringify({
                action: "submitReview",
                orderId: trackedOrderState.order.orderId,
                phone: trackedOrderState.phone,
                productId: productId,
                productName: productName,
                rating: rating,
                comment: comment
            })
        });
        const data = await res.json();
        if (!data || data.ok === false) {
            if (typeof showToast === "function") showToast((data && data.error) || "تعذر إرسال التقييم", "error");
            btnEl.disabled = false;
            btnEl.innerHTML = oldText;
            return;
        }
        trackedOrderState.reviewedIds.add(String(productId));
        if (typeof showToast === "function") showToast("شكراً لك! تم حفظ تقييمك بنجاح ⭐", "success");
        renderTrackedOrder();
    } catch (err) {
        if (typeof showToast === "function") showToast("حدث خطأ أثناء إرسال التقييم", "error");
        btnEl.disabled = false;
        btnEl.innerHTML = oldText;
    }
}
