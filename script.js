import { Client, Databases, Account, Storage, Functions, ID, Query, Permission, Role } from "https://cdn.jsdelivr.net/npm/appwrite@16.0.2/+esm";

const client = new Client()
  .setEndpoint("https://fra.cloud.appwrite.io/v1")
  .setProject("6b28fc320004d0ac395c");
const databases = new Databases(client);
const account = new Account(client);
const storage = new Storage(client);
const functions = new Functions(client);
const DB = "6b2901c7000d70cb849b";
const BUCKET = "images";
const FUNCTION_ID = "6b2c0d46003594b19c3e";
async function callFn(body) {
  const ex = await functions.createExecution(FUNCTION_ID, JSON.stringify(body), false);
  let data = {};
  try { data = JSON.parse(ex.responseBody || "{}"); } catch (e) {}
  if (!data.ok) throw new Error(data.error || "السيرفر ما رد صاح");
  return data;
}

const status = document.getElementById("status");
const box = document.getElementById("products");
const input = document.querySelector(".search-box input");
const cartCount = document.getElementById("cartCount");

let products = [], merchants = {}, cat = "", cityFilter = "";
let sortMode = "", favOnly = false;
const urlParams = new URLSearchParams(location.search);
let storeFilter = urlParams.get("store") || "";
let cart = JSON.parse(localStorage.getItem("souqna_cart") || "[]");
let favorites = JSON.parse(localStorage.getItem("souqna_favs") || "[]");
let currentUser = null, myMerchant = null;

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const money = n => Number(n || 0).toLocaleString("en-US");
const imgOf = p => p.image_id || p.image || p.image_url || p.img || "";
const cleanPhone = p => {
  let n = String(p || "").replace(/\D/g, "");
  if (n.startsWith("0")) n = "249" + n.slice(1);
  return n;
};
const waLink = (phone, text) => "whatsapp://send?phone=" + cleanPhone(phone) + (text ? "&text=" + encodeURIComponent(text) : "");
const normCat = s => {
  let x = String(s || "").trim().replace(/\s+/g, "").replace(/[إأآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").replace(/^ال/, "");
  const map = { "عطر": "عطور", "لبس": "ملابس", "ملبس": "ملابس", "هاتف": "هواتف", "تلفون": "هواتف", "جوال": "هواتف", "حذاء": "احذيه", "جزمه": "احذيه", "شنطه": "شنط", "اكسسوار": "اكسسوارات", "الكتروني": "الكترونيات", "اكل": "ماكولات", "طعام": "ماكولات" };
  return map[x] || x;
};
const hasCredit = m => m.is_active ?? (m.balance == null || Number(m.balance) > 0);
let myBalance = null;
async function loadWallet() {
  try { myBalance = (await callFn({ action: "myWallet" })).balance; }
  catch (e) { myBalance = myMerchant?.balance ?? null; }
}
const discountOf = p => Number(p.old_price) > Number(p.price) ? Math.round((1 - p.price / p.old_price) * 100) : 0;
const discountBadge = p => discountOf(p) ? `<span style="background:#c0392b;color:#fff;font-size:12px;font-weight:bold;padding:3px 8px;border-radius:20px">خصم ${discountOf(p)}%</span> <s style="color:#999;font-size:14px">${money(p.old_price)}</s>` : "";
const productLink = id => location.origin + location.pathname + "?product=" + id;
const storeLink = id => location.origin + location.pathname + "?store=" + id;

const toast = document.createElement("div");
toast.style.cssText = "display:none;position:fixed;bottom:84px;right:50%;transform:translateX(50%);background:#063F3C;color:#fff;padding:12px 20px;border-radius:30px;z-index:300;font-family:Tahoma,Arial;font-size:15px;box-shadow:0 6px 20px rgba(0,0,0,.25);white-space:nowrap";
document.body.appendChild(toast);
let toastTimer;
function showToast(msg) {
  toast.textContent = msg;
  toast.style.display = "block";
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.style.display = "none", 2200);
}

async function shareText(title, text, url) {
  if (navigator.share) {
    try { await navigator.share({ title, text, url }); return; } catch (e) { if (e.name === "AbortError") return; }
  }
  try { await navigator.clipboard.writeText(text + "\n" + url); showToast("🔗 اتنسخ الرابط"); }
  catch (e) { prompt("انسخ الرابط:", url); }
}
window.shareProduct = id => {
  const p = products.find(x => x.$id === id);
  if (!p) return;
  const m = merchants[p.merchant_id] || {};
  shareText(p.name, p.name + " بـ " + money(p.price) + " جنيه عند " + (m.name || p.merchant_name || "سوقنا"), productLink(id));
};
window.toggleFav = id => {
  if (favorites.includes(id)) { favorites = favorites.filter(x => x !== id); showToast("💔 اتشال من المفضلة"); }
  else { favorites.push(id); showToast("❤️ اتضاف للمفضلة"); }
  localStorage.setItem("souqna_favs", JSON.stringify(favorites));
  draw();
};

const merchantBtn = document.createElement("button");
merchantBtn.textContent = "🏪 أنا تاجر";
merchantBtn.style.cssText = "position:fixed;bottom:88px;left:18px;z-index:190;background:#063F3C;color:#fff;border:0;padding:13px 18px;border-radius:30px;font-size:15px;font-weight:bold;font-family:Tahoma,Arial";
document.body.appendChild(merchantBtn);

const authBox = document.createElement("div");
authBox.style.cssText = "display:none;position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:210;font-family:Tahoma,Arial";
document.body.appendChild(authBox);

const inp = "width:100%;box-sizing:border-box;padding:13px;margin:6px 0;border:1px solid #ddd;border-radius:12px;font-size:15px;font-family:Tahoma,Arial";
const btn = "width:100%;padding:14px;margin-top:10px;border:0;border-radius:12px;background:#063F3C;color:#fff;font-size:16px;font-weight:bold;font-family:Tahoma,Arial";
const btn2 = "width:100%;padding:12px;margin-top:8px;border:1px solid #063F3C;border-radius:12px;background:#fff;color:#063F3C;font-size:15px;font-weight:bold;font-family:Tahoma,Arial";
const btnDanger = "width:100%;padding:12px;margin-top:8px;border:1px solid #c0392b;border-radius:12px;background:#fff;color:#c0392b;font-size:15px;font-weight:bold;font-family:Tahoma,Arial";

function showAuth(html) {
  authBox.innerHTML = `<div style="position:absolute;bottom:0;right:0;left:0;background:#FFF9EF;border-radius:22px 22px 0 0;padding:20px;max-height:88%;overflow:auto" dir="rtl"><div style="display:flex;justify-content:space-between"><strong style="font-size:20px;color:#063F3C">🏪 حساب التاجر</strong><span id="closeAuth" style="font-size:22px;cursor:pointer">✕</span></div><div style="margin-top:12px">${html}</div></div>`;
  authBox.style.display = "block";
  document.getElementById("closeAuth").onclick = () => authBox.style.display = "none";
}
authBox.addEventListener("click", e => { if (e.target === authBox) authBox.style.display = "none"; });

function loginForm() {
  showAuth(`<input id="aEmail" type="email" placeholder="الإيميل" style="${inp}"><input id="aPass" type="password" placeholder="كلمة السر" style="${inp}"><button id="doLogin" style="${btn}">تسجيل الدخول</button><button id="goRegister" style="${btn2}">ما عندي حساب، سجل متجري</button><button id="goForgot" style="${btn2}">نسيت كلمة السر</button>`);
  document.getElementById("goRegister").onclick = registerForm;
  document.getElementById("goForgot").onclick = async () => {
    const email = document.getElementById("aEmail").value.trim();
    if (!email.includes("@")) return alert("اكتب إيميلك فوق أول");
    try {
      await account.createRecovery(email, location.origin + location.pathname);
      alert("رسلنا ليك رابط في إيميلك، افتحو واكتب كلمة سر جديدة");
    } catch (err) { alert("ما قدرنا نرسل الرابط: " + err.message); }
  };
  document.getElementById("doLogin").onclick = async e => {
    e.target.disabled = true;
    try {
      await account.createEmailPasswordSession(document.getElementById("aEmail").value.trim(), document.getElementById("aPass").value);
      await loadMe(); merchantHome();
    } catch (err) { alert("ما قدرنا ندخلك: " + err.message); e.target.disabled = false; }
  };
}

function registerForm() {
  showAuth(`<input id="rStore" maxlength="60" placeholder="اسم المتجر" style="${inp}"><input id="rCity" maxlength="60" placeholder="المدينة / الحي" style="${inp}"><input id="rPhone" type="tel" placeholder="رقم الواتساب 2499xxxxxxxx" style="${inp}"><input id="rEmail" type="email" placeholder="الإيميل" style="${inp}"><input id="rPass" type="password" placeholder="كلمة السر، 8 حروف على الأقل" style="${inp}"><button id="doRegister" style="${btn}">سجل متجري</button><button id="goLogin" style="${btn2}">عندي حساب أصلاً</button>`);
  document.getElementById("goLogin").onclick = loginForm;
  document.getElementById("doRegister").onclick = async e => {
    const store = document.getElementById("rStore").value.trim();
    const city = document.getElementById("rCity").value.trim();
    const phone = cleanPhone(document.getElementById("rPhone").value);
    const email = document.getElementById("rEmail").value.trim();
    const pass = document.getElementById("rPass").value;
    if (!store || !city || phone.length < 10 || !email.includes("@") || pass.length < 8) return alert("املأ كل الخانات صاح، وكلمة السر 8 حروف على الأقل");
    e.target.disabled = true;
    try {
      try { await account.create(ID.unique(), email, pass, store); }
      catch (err) { if (!String(err.message).toLowerCase().includes("already")) throw err; }
      try { await account.createEmailPasswordSession(email, pass); }
      catch (err) { await account.get(); }
      await loadMe();
      if (!myMerchant) await callFn({ action: "registerMerchant", name: store, city, phone });
      await loadMe(); merchantHome();
    } catch (err) { alert("ما قدرنا نسجلك: " + err.message); e.target.disabled = false; }
  };
}

function merchantHome() {
  if (!myMerchant) {
    showAuth(`<p style="color:#063F3C">حسابك موجود، باقي تكمل بيانات متجرك:</p><input id="cStore" maxlength="60" placeholder="اسم المتجر" style="${inp}"><input id="cCity" maxlength="60" placeholder="المدينة / الحي" style="${inp}"><input id="cPhone" type="tel" placeholder="رقم الواتساب" style="${inp}"><button id="doComplete" style="${btn}">إكمال تسجيل المتجر</button><button id="doLogout" style="${btn2}">تسجيل الخروج</button>`);
    document.getElementById("doComplete").onclick = async e => {
      const name = document.getElementById("cStore").value.trim();
      const city = document.getElementById("cCity").value.trim();
      const phone = cleanPhone(document.getElementById("cPhone").value);
      if (!name || !city || phone.length < 10) return alert("املأ كل الخانات صاح");
      e.target.disabled = true;
      try {
        await callFn({ action: "registerMerchant", name, city, phone });
        await loadMe(); merchantHome();
      } catch (err) { alert("ما قدرنا نكمل التسجيل: " + err.message); e.target.disabled = false; }
    };
  } else {
    const approved = (myMerchant.status || "").trim() === "approved";
    const lowBalance = approved && !(myBalance == null ? hasCredit(myMerchant) : Number(myBalance) > 0);
    showAuth(`<p style="font-size:18px;color:#063F3C"><b>${esc(myMerchant.name)}</b> • ${esc(myMerchant.city || "")}</p><p style="color:#555">${approved ? "✅ متجرك موافق عليهو وشغال" : "⏳ متجرك في انتظار الموافقة"}</p><p style="color:#555">رصيدك: <b>${myBalance == null ? "—" : money(myBalance) + " جنيه"}</b></p>${lowBalance ? `<p style="color:#c0392b">⚠️ رصيدك خلص، منتجاتك ما حتظهر للزبائن لحدي ما تشحن</p>` : ""}${approved ? `<button id="goAddProduct" style="${btn}">➕ إضافة منتج</button><button id="goMyProducts" style="${btn2}">📦 منتجاتي</button><button id="goOrders" style="${btn2}">🧾 طلباتي وتأكيدها</button><button id="shareMyStore" style="${btn2}">🔗 شارك رابط متجري</button>` : ""}<button id="doLogout" style="${btn2}">تسجيل الخروج</button>`);
    if (approved) {
      document.getElementById("goAddProduct").onclick = () => productForm(null);
      document.getElementById("goMyProducts").onclick = showMyProducts;
      document.getElementById("goOrders").onclick = showOrders;
      document.getElementById("shareMyStore").onclick = () => shareText(myMerchant.name, "شوف منتجات " + myMerchant.name + " في سوقنا", storeLink(myMerchant.$id));
    }
  }
  document.getElementById("doLogout").onclick = async () => {
    await account.deleteSession("current");
    currentUser = null; myMerchant = null;
    merchantBtn.textContent = "🏪 أنا تاجر";
    authBox.style.display = "none";
  };
}

async function compressImage(file) {
  if (file.size < 300000) return file;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 1000 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise(r => canvas.toBlob(r, "image/jpeg", 0.8));
    return blob ? new File([blob], "product.jpg", { type: "image/jpeg" }) : file;
  } catch (e) { return file; }
}

function productForm(p) {
  const editing = !!p;
  const cats = [...new Set([...document.querySelectorAll(".cat p")].map(x => x.textContent.trim()).concat(products.map(x => x.category), p?.category || []).filter(Boolean))];
  showAuth(`
    <p style="font-size:18px;color:#063F3C"><b>${editing ? "✏️ تعديل منتج" : "➕ منتج جديد"}</b></p>
    <input id="pName" maxlength="80" placeholder="اسم المنتج" value="${esc(p?.name || "")}" style="${inp}">
    <input id="pPrice" type="number" min="1" placeholder="السعر بالجنيه" value="${esc(p?.price ?? "")}" style="${inp}">
    <input id="pOldPrice" type="number" min="0" placeholder="السعر قبل الخصم (اختياري)" value="${esc(p?.old_price || "")}" style="${inp}">
    <select id="pCategory" style="${inp}"><option value="">اختار التصنيف</option>${cats.map(c => `<option value="${esc(c)}" ${normCat(c) === normCat(p?.category) ? "selected" : ""}>${esc(c)}</option>`).join("")}</select>
    <input id="pStock" type="number" min="0" placeholder="الكمية المتوفرة" value="${esc(p?.stock ?? "")}" style="${inp}">
    <label style="display:block;background:#fff;border:2px dashed #063F3C;border-radius:12px;padding:16px;text-align:center;color:#063F3C;font-weight:bold;margin:6px 0;cursor:pointer">📷 اختار صورة المنتج من المعرض<input id="pImageFile" type="file" accept="image/jpeg,image/png,image/webp" style="display:none"></label>
    <img id="pPreview" style="display:none;width:100%;max-height:220px;object-fit:contain;border-radius:12px;background:#fff">
    <textarea id="pDesc" maxlength="1000" placeholder="وصف المنتج (اختياري)" style="${inp}">${esc(p?.description || "")}</textarea>
    <button id="doSaveProduct" style="${btn}">${editing ? "حفظ التعديل" : "نشر المنتج"}</button>
    ${editing ? `<button id="doDeleteProduct" style="${btnDanger}">🗑️ حذف المنتج</button>` : ""}
    <button id="backHome" style="${btn2}">رجوع</button>`);
  const preview = document.getElementById("pPreview");
  const fileInput = document.getElementById("pImageFile");
  let imageUrl = p ? imgOf(p) : "";
  if (imageUrl) { preview.src = imageUrl; preview.style.display = "block"; }
  preview.onerror = () => preview.style.display = "none";
  fileInput.addEventListener("change", () => {
    const file = fileInput.files[0];
    if (file) { preview.src = URL.createObjectURL(file); preview.style.display = "block"; }
  });
  document.getElementById("backHome").onclick = editing ? showMyProducts : merchantHome;
  document.getElementById("doSaveProduct").onclick = async e => {
    const name = document.getElementById("pName").value.trim();
    const price = Math.round(Number(document.getElementById("pPrice").value));
    const oldPrice = Math.round(Number(document.getElementById("pOldPrice").value) || 0);
    const stock = Math.max(0, Math.round(Number(document.getElementById("pStock").value) || 0));
    if (!name || !(price > 0)) return alert("اكتب اسم المنتج وسعر صاح");
    if (oldPrice && oldPrice <= price) return alert("السعر قبل الخصم لازم يكون أكبر من السعر الحالي");
    const rawFile = fileInput.files[0];
    if (rawFile && !["image/jpeg", "image/png", "image/webp"].includes(rawFile.type)) return alert("اختار صورة jpg أو png أو webp بس");
    const saveBtn = e.target;
    saveBtn.disabled = true;
    try {
      if (rawFile) {
        saveBtn.textContent = "جاري رفع الصورة...";
        const file = await compressImage(rawFile);
        if (file.size > 3 * 1024 * 1024) throw new Error("الصورة أكبر من 3MB");
        const uploaded = await storage.createFile(BUCKET, ID.unique(), file,
          [Permission.read(Role.any()), Permission.delete(Role.user(currentUser.$id))]);
        imageUrl = `https://fra.cloud.appwrite.io/v1/storage/buckets/${BUCKET}/files/${uploaded.$id}/view?project=6b28fc320004d0ac395c`;
      }
      saveBtn.textContent = "جاري الحفظ...";
      await callFn({
        action: "saveProduct",
        product_id: editing ? p.$id : "",
        name, price, stock,
        old_price: oldPrice > price ? oldPrice : 0,
        category: document.getElementById("pCategory").value.trim(),
        description: document.getElementById("pDesc").value.trim(),
        image_id: imageUrl
      });
      await refreshData();
      showToast(editing ? "✅ اتعدل المنتج" : "✅ اتنشر المنتج: " + name);
      editing ? showMyProducts() : merchantHome();
    } catch (err) {
      alert("ما قدرنا نحفظ المنتج: " + err.message);
      saveBtn.disabled = false;
      saveBtn.textContent = editing ? "حفظ التعديل" : "نشر المنتج";
    }
  };
  if (editing) document.getElementById("doDeleteProduct").onclick = async () => {
    if (!confirm("متأكد داير تحذف " + p.name + "؟")) return;
    try {
      await callFn({ action: "deleteProduct", product_id: p.$id });
      await refreshData();
      showToast("🗑️ اتحذف المنتج");
      showMyProducts();
    } catch (err) { alert("ما قدرنا نحذف: " + err.message); }
  };
}

async function showMyProducts() {
  showAuth(`<p style="color:#555">جاري جلب منتجاتك...</p>`);
  try {
    const res = await databases.listDocuments(DB, "products", [Query.equal("merchant_id", myMerchant.$id), Query.orderDesc("$createdAt"), Query.limit(100)]);
    const low = res.documents.filter(p => Number(p.stock || 0) <= 3).length;
    if (!res.documents.length) {
      showAuth(`<p style="color:#555">ما عندك منتجات لسه.</p><button id="backHome" style="${btn2}">رجوع</button>`);
    } else {
      showAuth(`<p style="font-size:18px;color:#063F3C"><b>📦 منتجاتي (${res.documents.length})</b></p>${low ? `<p style="color:#c0392b">⚠️ ${low} منتج كميتو 3 أو أقل</p>` : ""}` + res.documents.map(p => `
        <div style="background:#fff;border-radius:14px;padding:12px;margin-bottom:10px;display:flex;gap:12px;align-items:center">
          ${imgOf(p) ? `<img src="${esc(imgOf(p))}" onerror="this.remove()" style="width:56px;height:56px;object-fit:contain;border-radius:10px;background:#FFF9EF">` : ""}
          <div style="flex:1"><b style="color:#063F3C">${esc(p.name)}</b><br>${discountBadge(p)} <span style="color:#C9A227;font-weight:bold">${money(p.price)} جنيه</span> <span style="color:${Number(p.stock || 0) <= 3 ? "#c0392b" : "#999"};font-size:13px">• الكمية: ${p.stock ?? 0}</span></div>
          <button data-edit="${p.$id}" style="border:1px solid #063F3C;background:#fff;color:#063F3C;border-radius:10px;padding:9px 14px;font-weight:bold;font-family:Tahoma,Arial">تعديل</button>
        </div>`).join("") + `<button id="backHome" style="${btn2}">رجوع</button>`);
      authBox.querySelectorAll("[data-edit]").forEach(b => b.onclick = () => productForm(res.documents.find(x => x.$id === b.dataset.edit)));
    }
    document.getElementById("backHome").onclick = merchantHome;
  } catch (e) { alert("ما قدرنا نجيب منتجاتك: " + e.message); merchantHome(); }
}

const ORDER_STATUS = {
  pending: "⏳ في الانتظار",
  confirmed: "✅ مؤكد",
  shipped: "🚚 اتشحن",
  delivered: "📦 اتسلم",
  rejected: "❌ مرفوض",
  cancelled: "🚫 ملغي"
};
const orderBtn = (color, bg) => `flex:1;border:1px solid ${color};background:${bg};color:${bg === "#fff" ? color : "#fff"};border-radius:10px;padding:11px;font-weight:bold;font-family:Tahoma,Arial`;

async function showOrders() {
  showAuth(`<p style="color:#555">جاري جلب الطلبات...</p>`);
  try {
    const res = await databases.listDocuments(DB, "orders", [Query.equal("merchant_id", myMerchant.$id), Query.orderDesc("$createdAt"), Query.limit(100)]);
    const pending = res.documents.filter(o => o.status === "pending").length;
    const sold = res.documents.filter(o => ["confirmed", "shipped", "delivered"].includes(o.status));
    const revenue = sold.reduce((s, o) => s + Number(o.total_price || 0), 0);
    const commission = sold.reduce((s, o) => s + Number(o.commission_amount || 0), 0);
    if (!res.documents.length) {
      showAuth(`<p style="color:#555">ما عندك طلبات لسه.</p><button id="backHome" style="${btn2}">رجوع</button>`);
    } else {
      showAuth(`<p style="font-size:18px;color:#063F3C"><b>🧾 طلباتي</b> ${pending ? `<span style="color:#c0392b;font-size:14px">(${pending} في الانتظار)</span>` : ""}</p>
        <div style="background:#EAF3F1;border-radius:14px;padding:14px;margin-bottom:12px;color:#063F3C">📊 مبيعاتك: <b>${money(revenue)} جنيه</b> • عمولات: <b>${money(commission)} جنيه</b> • طلبات ناجحة: <b>${sold.length}</b></div>` + res.documents.map(o => `
        <div style="background:#fff;border-radius:14px;padding:14px;margin-bottom:12px">
          <b style="color:#063F3C">المجموع: ${money(o.total_price)} جنيه</b>
          <p style="color:#555">الزبون: ${esc(o.customer_name || "غير معروف")} • <a href="${waLink(o.customer_phone)}" style="color:#25D366;font-weight:bold">${esc(o.customer_phone || "")}</a></p>
          <p style="color:#555">${esc(o.note || "")} • الكمية: ${o.quantity || 1}</p>
          <p style="color:#555">العمولة: <b>${money(o.commission_amount)} جنيه</b> • الحالة: ${ORDER_STATUS[o.status] || esc(o.status || "")}</p>
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">
            ${o.status === "pending" ? `<button data-confirm="${o.$id}" style="${orderBtn("#063F3C", "#063F3C")}">✅ تأكيد</button><button data-status="rejected" data-id="${o.$id}" style="${orderBtn("#c0392b", "#fff")}">❌ رفض</button>` : ""}
            ${o.status === "confirmed" ? `<button data-status="shipped" data-id="${o.$id}" style="${orderBtn("#063F3C", "#063F3C")}">🚚 اتشحن</button><button data-status="cancelled" data-id="${o.$id}" style="${orderBtn("#c0392b", "#fff")}">🚫 إلغاء</button>` : ""}
            ${o.status === "shipped" ? `<button data-status="delivered" data-id="${o.$id}" style="${orderBtn("#063F3C", "#063F3C")}">📦 اتسلم</button><button data-status="cancelled" data-id="${o.$id}" style="${orderBtn("#c0392b", "#fff")}">🚫 إلغاء</button>` : ""}
          </div>
        </div>`).join("") + `<button id="backHome" style="${btn2}">رجوع</button>`);
      authBox.querySelectorAll("[data-confirm]").forEach(b => b.onclick = () => confirmOrder(b.dataset.confirm, b));
      authBox.querySelectorAll("[data-status]").forEach(b => b.onclick = () => changeOrderStatus(b.dataset.id, b.dataset.status, b));
    }
    document.getElementById("backHome").onclick = merchantHome;
  } catch (e) { alert("ما قدرنا نجيب الطلبات: " + e.message); merchantHome(); }
}

async function confirmOrder(id, button) {
  if (button) { button.disabled = true; button.textContent = "جاري التأكيد..."; }
  try {
    const r = await callFn({ action: "confirmOrder", order_id: id });
    await loadMe();
    await showOrders();
    showToast(r.deducted ? "✅ اتأكد، اتخصمت عمولة " + money(r.deducted) + " جنيه" : "✅ اتأكد الطلب");
  } catch (e) {
    alert("ما قدرنا نأكد الطلب: " + e.message);
    if (button) { button.disabled = false; button.textContent = "✅ تأكيد"; }
  }
}

async function changeOrderStatus(id, status, button) {
  const names = { rejected: "ترفض", shipped: "تشحن", delivered: "تسلم", cancelled: "تلغي" };
  if ((status === "rejected" || status === "cancelled") && !confirm("متأكد داير " + names[status] + " الطلب دا؟")) return;
  if (button) { button.disabled = true; button.textContent = "جاري..."; }
  try {
    const r = await callFn({ action: "updateOrderStatus", order_id: id, status });
    await loadMe();
    await showOrders();
    showToast(ORDER_STATUS[status] + (r.refunded ? "، رجعت عمولة " + money(r.refunded) + " جنيه" : ""));
  } catch (e) {
    alert("ما قدرنا نغير حالة الطلب: " + e.message);
    await showOrders();
  }
}

async function loadMe() {
  try {
    currentUser = await account.get();
    const res = await databases.listDocuments(DB, "merchants", [Query.equal("user_id", currentUser.$id)]);
    myMerchant = res.documents[0] || null;
    myBalance = null;
    if (myMerchant) await loadWallet();
    merchantBtn.textContent = myMerchant ? "🏪 " + myMerchant.name : "🏪 حسابي";
  } catch (e) { currentUser = null; myMerchant = null; }
}
merchantBtn.onclick = () => currentUser ? merchantHome() : loginForm();
loadMe();

const recoveryParams = new URLSearchParams(location.search);
if (recoveryParams.get("userId") && recoveryParams.get("secret")) {
  const newPass = prompt("اكتب كلمة السر الجديدة، 8 حروف على الأقل");
  if (newPass && newPass.length >= 8) {
    account.updateRecovery(recoveryParams.get("userId"), recoveryParams.get("secret"), newPass)
      .then(() => { alert("✅ اتغيرت كلمة السر، سجل دخولك هسي"); history.replaceState(null, "", location.pathname); loginForm(); })
      .catch(err => alert("الرابط ما اشتغل: " + err.message));
  }
}

const drawer = document.createElement("div");
drawer.style.cssText = "display:none;position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:200;font-family:Tahoma,Arial";
drawer.innerHTML = `<div style="position:absolute;bottom:0;right:0;left:0;background:#FFF9EF;border-radius:22px 22px 0 0;padding:20px;max-height:82%;overflow:auto" dir="rtl"><div style="display:flex;justify-content:space-between"><strong style="font-size:20px;color:#063F3C">🛒 سلة التسوق</strong><span id="closeCart" style="font-size:22px;cursor:pointer">✕</span></div><div id="cartItems" style="margin-top:14px"></div></div>`;
document.body.appendChild(drawer);

const detailBox = document.createElement("div");
detailBox.style.cssText = "display:none;position:fixed;inset:0;background:rgba(0,0,0,.5);z-index:205;font-family:Tahoma,Arial";
document.body.appendChild(detailBox);
detailBox.addEventListener("click", e => { if (e.target === detailBox) detailBox.style.display = "none"; });

window.openProduct = id => {
  const p = products.find(x => x.$id === id);
  if (!p) return;
  const m = merchants[p.merchant_id] || {};
  const img = imgOf(p);
  const out = Number(p.stock || 0) <= 0;
  detailBox.innerHTML = `
    <div style="position:absolute;bottom:0;right:0;left:0;background:#FFF9EF;border-radius:22px 22px 0 0;padding:20px;max-height:90%;overflow:auto" dir="rtl">
      <div style="display:flex;justify-content:space-between;align-items:center">
        <strong style="font-size:20px;color:#063F3C">${esc(p.name)}</strong>
        <span id="closeDetail" style="font-size:22px;cursor:pointer">✕</span>
      </div>
      ${img ? `<img src="${esc(img)}" onerror="this.remove()" style="width:100%;max-height:320px;object-fit:contain;border-radius:16px;background:#fff;margin-top:12px">` : ""}
      ${discountOf(p) ? `<p style="margin:14px 0 0">${discountBadge(p)} جنيه</p>` : ""}
      <b style="display:block;margin:8px 0 6px;color:#C9A227;font-size:24px">${money(p.price)} جنيه</b>
      <p style="margin:0;color:#063F3C">🏪 ${esc(m.name || p.merchant_name || "")}${m.city ? " • " + esc(m.city) : ""}</p>
      ${p.category ? `<p style="margin:6px 0 0;color:#999;font-size:14px">التصنيف: ${esc(p.category)}</p>` : ""}
      <p style="margin:6px 0 0;color:${out ? "#c0392b" : "#555"};font-size:14px">${out ? "❌ الكمية خلصت" : "المتوفر: " + p.stock}</p>
      ${p.description ? `<p style="margin:14px 0 0;color:#333;line-height:1.9;background:#fff;border-radius:14px;padding:14px">${esc(p.description)}</p>` : `<p style="margin:14px 0 0;color:#999">التاجر ما كتب وصف للمنتج دا.</p>`}
      <button id="detailAdd" style="${btn};${out ? "opacity:.5" : ""}" ${out ? "disabled" : ""}>🛒 أضف للسلة</button>
      <div style="display:flex;gap:8px">
        <button id="detailFav" style="${btn2};flex:1">${favorites.includes(id) ? "❤️ في المفضلة" : "🤍 المفضلة"}</button>
        <button id="detailShare" style="${btn2};flex:1">🔗 شارك المنتج</button>
      </div>
      <button id="detailStore" style="${btn2}">🏪 شوف كل منتجات المتجر</button>
    </div>`;
  detailBox.style.display = "block";
  document.getElementById("closeDetail").onclick = () => detailBox.style.display = "none";
  const addBtn = document.getElementById("detailAdd");
  if (addBtn && !out) addBtn.onclick = () => { addCart(id); detailBox.style.display = "none"; };
  document.getElementById("detailFav").onclick = () => { toggleFav(id); openProduct(id); };
  document.getElementById("detailShare").onclick = () => shareProduct(id);
  document.getElementById("detailStore").onclick = () => {
    storeFilter = p.merchant_id;
    detailBox.style.display = "none";
    draw();
    box.scrollIntoView({ behavior: "smooth" });
    showToast("🏪 منتجات " + (m.name || ""));
  };
};

function saveCart() {
  localStorage.setItem("souqna_cart", JSON.stringify(cart));
  const n = cart.reduce((s, i) => s + i.qty, 0);
  cartCount.textContent = n ? "(" + n + ")" : "";
}

function drawCart() {
  const items = document.getElementById("cartItems");
  if (!cart.length) { items.innerHTML = "<p style='text-align:center;color:#888'>سلتك فاضية، ضيف منتج أول</p>"; return; }
  const groups = {};
  cart.forEach(i => { const k = i.merchant_id || "x"; (groups[k] = groups[k] || []).push(i); });
  items.innerHTML = Object.entries(groups).map(([key, list]) => {
    const total = list.reduce((s, i) => s + i.price * i.qty, 0);
    return `<div style="margin-bottom:22px"><b style="color:#063F3C">🏪 ${esc(list[0].merchant || "تاجر سوقنا")}</b><div style="margin-top:10px">` +
    list.map(i => `<div style="background:#fff;border-radius:14px;padding:12px;margin-bottom:10px;display:flex;justify-content:space-between;align-items:center"><div><b style="color:#063F3C">${esc(i.name)}</b><br><span style="color:#C9A227;font-weight:bold">${money(i.price * i.qty)} جنيه</span></div><div style="display:flex;gap:10px;align-items:center;font-size:18px"><button onclick="changeQty('${i.id}',1)" style="width:32px;height:32px;border-radius:50%;border:0;background:#EAF3F1">+</button><b>${i.qty}</b><button onclick="changeQty('${i.id}',-1)" style="width:32px;height:32px;border-radius:50%;border:0;background:#EAF3F1">−</button></div></div>`).join("") +
    `</div><div style="font-weight:bold;color:#063F3C;margin:10px 0">المجموع: ${money(total)} جنيه</div><button onclick="checkout('${key}', this)" style="background:#25D366;color:#fff;border:0;width:100%;padding:14px;border-radius:12px;font-size:16px;font-weight:bold;font-family:Tahoma,Arial">اطلب واتساب</button></div>`;
  }).join("");
}

window.addCart = id => {
  const p = products.find(x => x.$id === id);
  if (!p) return;
  const found = cart.find(i => i.id === id);
  if (found && found.qty >= Number(p.stock || 0)) return showToast("⚠️ دي كل الكمية المتوفرة");
  const m = merchants[p.merchant_id];
  if (found) found.qty++;
  else cart.push({ id, name: p.name, price: Number(p.price), qty: 1, merchant_id: p.merchant_id || "", merchant: (m && m.name) || p.merchant_name || "", phone: (m && (m.whatsapp || m.phone)) || p.merchant_phone || "" });
  saveCart(); showToast("🛒 اتضاف للسلة: " + p.name);
};

window.changeQty = (id, d) => {
  const item = cart.find(i => i.id === id);
  if (!item) return;
  const p = products.find(x => x.$id === id);
  if (d > 0 && p && item.qty >= Number(p.stock || 0)) return showToast("⚠️ دي كل الكمية المتوفرة");
  item.qty += d;
  if (item.qty <= 0) cart = cart.filter(i => i.id !== id);
  saveCart(); drawCart();
};

document.getElementById("cartBtn").addEventListener("click", () => { drawCart(); drawer.style.display = "block"; });
document.getElementById("closeCart").addEventListener("click", () => drawer.style.display = "none");
drawer.addEventListener("click", e => { if (e.target === drawer) drawer.style.display = "none"; });

const toolbar = document.createElement("div");
toolbar.style.cssText = "display:flex;gap:8px;flex-wrap:wrap;margin:12px 16px;font-family:Tahoma,Arial";
toolbar.innerHTML = `
  <button data-sort="low" style="border:1px solid #063F3C;background:#fff;color:#063F3C;border-radius:30px;padding:9px 16px;font-weight:bold;font-family:Tahoma,Arial">⬇️ الأرخص</button>
  <button data-sort="high" style="border:1px solid #063F3C;background:#fff;color:#063F3C;border-radius:30px;padding:9px 16px;font-weight:bold;font-family:Tahoma,Arial">⬆️ الأغلى</button>
  <button id="favToggle" style="border:1px solid #c0392b;background:#fff;color:#c0392b;border-radius:30px;padding:9px 16px;font-weight:bold;font-family:Tahoma,Arial">❤️ المفضلة</button>
  <button id="clearStore" style="display:none;border:1px solid #063F3C;background:#C9A227;color:#063F3C;border-radius:30px;padding:9px 16px;font-weight:bold;font-family:Tahoma,Arial">🏪 كل المتاجر ✕</button>`;
box.parentNode.insertBefore(toolbar, box);
toolbar.querySelectorAll("[data-sort]").forEach(b => b.onclick = () => {
  sortMode = sortMode === b.dataset.sort ? "" : b.dataset.sort;
  toolbar.querySelectorAll("[data-sort]").forEach(x => x.style.background = x.dataset.sort === sortMode ? "#C9A227" : "#fff");
  draw();
});
document.getElementById("favToggle").onclick = e => {
  favOnly = !favOnly;
  e.target.style.background = favOnly ? "#fdecea" : "#fff";
  draw();
  if (favOnly && !favorites.length) showToast("لسه ما ضفت مفضلة، اضغط 🤍 على أي منتج");
};
document.getElementById("clearStore").onclick = () => { storeFilter = ""; draw(); };

function draw() {
  const q = input.value.trim();
  document.getElementById("clearStore").style.display = storeFilter ? "block" : "none";
  let list = products.filter(p => {
    const m = merchants[p.merchant_id];
    const ok = m && (m.status || "").trim() === "approved" && hasCredit(m);
    const hay = [p.name, p.description, p.category, m?.name, m?.city].join(" ");
    return ok && p.is_available !== false && (!storeFilter || p.merchant_id === storeFilter) && (!favOnly || favorites.includes(p.$id)) && (!cat || normCat(p.category) === normCat(cat)) && (!cityFilter || normCat(m.city) === normCat(cityFilter)) && hay.includes(q);
  });
  if (sortMode === "low") list = [...list].sort((a, b) => Number(a.price) - Number(b.price));
  if (sortMode === "high") list = [...list].sort((a, b) => Number(b.price) - Number(a.price));
  status.textContent = list.length ? "" : (favOnly ? "ما عندك منتجات في المفضلة" : "ما لقينا منتج مطابق");
  box.innerHTML = list.map(p => {
    const m = merchants[p.merchant_id];
    const img = imgOf(p);
    const out = Number(p.stock || 0) <= 0;
    return `<div onclick="openProduct('${p.$id}')" style="cursor:pointer;position:relative">
      <button onclick="event.stopPropagation();toggleFav('${p.$id}')" style="position:absolute;top:8px;left:8px;z-index:2;width:38px;height:38px;border-radius:50%;border:0;background:rgba(255,255,255,.92);font-size:18px">${favorites.includes(p.$id) ? "❤️" : "🤍"}</button>
      ${img ? `<img src="${esc(img)}" onerror="this.remove()" style="width:100%;height:140px;object-fit:contain;background:#fff;border-radius:12px">` : `<div style="width:100%;height:140px;background:#EAF3F1;border-radius:12px;display:flex;align-items:center;justify-content:center;font-size:44px">🛍️</div>`}<h3 style="margin:10px 0 4px;color:#063F3C">${esc(p.name)}</h3><p style="margin:0;color:#999;font-size:14px">${esc(p.category || "")}</p><p style="margin:4px 0 0;color:#063F3C;font-size:13px">🏪 ${esc(m.name)} • ${esc(m.city || "")}</p>${discountOf(p) ? `<p style="margin:8px 0 0">${discountBadge(p)}</p>` : ""}<b style="display:block;margin:8px 0;color:#C9A227;font-size:18px">${money(p.price)} جنيه</b>${out ? `<p style="color:#c0392b;font-size:13px;margin:0 0 8px">الكمية خلصت</p>` : ""}<button onclick="event.stopPropagation();addCart('${p.$id}')" ${out ? "disabled style='opacity:.5'" : ""}>أضف للسلة</button></div>`;
  }).join("");
}

input.addEventListener("input", draw);
document.querySelectorAll(".cat").forEach(c => {
  c.addEventListener("click", () => {
    const name = c.querySelector("p").textContent.trim();
    cat = (cat === name) ? "" : name;
    document.querySelectorAll(".cat").forEach(x => x.style.opacity = (!cat || x === c) ? "1" : ".4");
    draw();
  });
});

async function refreshData() {
  const [pRes, mRes] = await Promise.all([
    databases.listDocuments(DB, "products", [Query.limit(100)]),
    databases.listDocuments(DB, "merchants", [Query.limit(100)])
  ]);
  products = pRes.documents;
  merchants = {};
  mRes.documents.forEach(m => merchants[m.$id] = m);
  draw();
}

saveCart();
status.textContent = "جاري تحميل المنتجات...";
try {
  await refreshData();
  const sharedProduct = urlParams.get("product");
  if (sharedProduct) openProduct(sharedProduct);
  if (storeFilter && merchants[storeFilter]) showToast("🏪 منتجات " + merchants[storeFilter].name);
} catch (e) {
  status.textContent = "في خطأ: " + e.message;
}

let ordering = false;
window.checkout = async (mid, button) => {
  if (ordering) return;
  const items = cart.filter(i => i.merchant_id === mid);
  if (!items.length) return;
  const customer_name = (prompt("اسمك شنو؟", localStorage.getItem("souqna_name") || "") || "").trim().slice(0, 60);
  if (!customer_name) return alert("اكتب اسمك عشان التاجر يعرف الطلب من منو");
  localStorage.setItem("souqna_name", customer_name);
  const customer_phone = cleanPhone(prompt("رقم تلفونك؟", localStorage.getItem("souqna_phone") || "") || "");
  if (customer_phone.length < 10) return alert("اكتب رقم تلفون صاح عشان التاجر يتواصل معاك");
  localStorage.setItem("souqna_phone", customer_phone);
  ordering = true;
  if (button) { button.disabled = true; button.textContent = "جاري إرسال الطلب..."; }
  try {
    const r = await callFn({
      action: "createOrder", customer_name, customer_phone,
      items: items.map(i => ({ product_id: i.id, qty: i.qty }))
    });
    cart = cart.filter(i => i.merchant_id !== mid);
    saveCart(); drawCart();
    drawer.style.display = "none";
    const msg = `طلب جديد من سوقنا\nالزبون: ${customer_name}\nالتلفون: ${customer_phone}\nالمتجر: ${r.merchant_name}\n${r.lines.join("\n")}\nالمجموع: ${money(r.total)} جنيه`;
    location.href = waLink(r.whatsapp, msg);
  } catch (e) {
    alert("الطلب ما اتسجل في النظام: " + e.message);
    if (button) { button.disabled = false; button.textContent = "اطلب واتساب"; }
  } finally {
    ordering = false;
  }
};

// ===== لوحة الأدمن =====
const ADMIN_ID = "6b324b54000e964a0fb3";
const adminBtn = document.createElement("button");
adminBtn.textContent = "👑 الأدمن";
adminBtn.style.cssText = "display:none;position:fixed;bottom:148px;left:18px;z-index:190;background:#C9A227;color:#063F3C;border:0;padding:13px 18px;border-radius:30px;font-size:15px;font-weight:bold;font-family:Tahoma,Arial";
document.body.appendChild(adminBtn);
setInterval(() => {
  adminBtn.style.display = (currentUser && currentUser.$id === ADMIN_ID) ? "block" : "none";
}, 1000);

async function showAdmin() {
  showAuth(`<p style="color:#555">جاري جلب التجار...</p>`);
  try {
    const r = await callFn({ action: "adminList" });
    const list = r.merchants || [];
    const pending = list.filter(m => (m.status || "").trim() !== "approved").length;
    showAuth(`<p style="font-size:18px;color:#063F3C"><b>👑 لوحة الأدمن</b> <span style="color:#555;font-size:14px">(${list.length} تاجر${pending ? "، " + pending + " منتظر" : ""})</span></p>` +
      (list.length ? list.map(m => {
        const st = (m.status || "").trim();
        return `<div style="background:#fff;border-radius:14px;padding:14px;margin-bottom:12px">
          <b style="color:#063F3C">${esc(m.name)}</b> <span style="color:#999;font-size:13px">• ${esc(m.city || "")}</span>
          <p style="color:#555;margin:6px 0">الحالة: ${st === "approved" ? "✅ موافق" : st === "suspended" ? "⛔ موقوف" : "⏳ منتظر"} • الرصيد: <b>${money(m.balance)} جنيه</b> • العمولة: ${m.commission_rate ?? 3}%</p>
          <p style="color:#555;margin:6px 0">واتساب: <a href="${waLink(m.whatsapp || m.phone)}" style="color:#25D366;font-weight:bold">${esc(m.phone || "")}</a></p>
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">
            ${st !== "approved" ? `<button data-approve="${m.$id}" style="flex:1;border:0;background:#063F3C;color:#fff;border-radius:10px;padding:11px;font-weight:bold;font-family:Tahoma,Arial">✅ موافقة</button>` : `<button data-suspend="${m.$id}" style="flex:1;border:1px solid #c0392b;background:#fff;color:#c0392b;border-radius:10px;padding:11px;font-weight:bold;font-family:Tahoma,Arial">⛔ إيقاف</button>`}
            <button data-charge="${m.$id}" data-name="${esc(m.name)}" style="flex:1;border:0;background:#C9A227;color:#063F3C;border-radius:10px;padding:11px;font-weight:bold;font-family:Tahoma,Arial">💰 شحن رصيد</button>
            <button data-rate="${m.$id}" data-name="${esc(m.name)}" style="flex:1;border:1px solid #063F3C;background:#fff;color:#063F3C;border-radius:10px;padding:11px;font-weight:bold;font-family:Tahoma,Arial">٪ العمولة</button>
          </div>
        </div>`;
      }).join("") : `<p style="color:#555">ما في تجار مسجلين لسه.</p>`));
    const update = async (id, data, msg) => {
      try {
        await callFn({ action: "adminUpdateMerchant", merchant_id: id, ...data });
        await refreshData();
        showToast(msg);
        showAdmin();
      } catch (e) { alert("ما قدرنا ننفذ: " + e.message); }
    };
    authBox.querySelectorAll("[data-approve]").forEach(b => b.onclick = () => update(b.dataset.approve, { status: "approved" }, "✅ تمت الموافقة"));
    authBox.querySelectorAll("[data-suspend]").forEach(b => b.onclick = () => { if (confirm("توقف التاجر دا؟ منتجاتو حتختفي")) update(b.dataset.suspend, { status: "suspended" }, "⛔ اتوقف التاجر"); });
    authBox.querySelectorAll("[data-charge]").forEach(b => b.onclick = () => {
      const amount = Math.round(Number(prompt("تشحن كم جنيه لـ " + b.dataset.name + "؟ (بالسالب للخصم)", "1000")));
      if (amount) update(b.dataset.charge, { add_balance: amount }, "💰 اتشحن " + money(amount) + " جنيه");
    });
    authBox.querySelectorAll("[data-rate]").forEach(b => b.onclick = () => {
      const answer = prompt("عمولة " + b.dataset.name + " كم في المية؟", "3");
      if (answer === null || !answer.trim()) return;
      const rate = Number(answer);
      if (rate >= 0 && rate <= 50) update(b.dataset.rate, { commission_rate: rate }, "٪ بقت العمولة " + rate + "%");
    });
  } catch (e) { alert("ما قدرنا نفتح لوحة الأدمن: " + e.message); }
}
adminBtn.onclick = showAdmin;

// ===== ربط أزرار الواجهة =====
const openAdd = () => {
  if (!currentUser) return registerForm();
  if (myMerchant && (myMerchant.status || "").trim() === "approved") return productForm(null);
  merchantHome();
};
document.getElementById("addBtn").onclick = openAdd;
document.getElementById("startBtn").onclick = openAdd;
document.getElementById("accountBtn").onclick = () => currentUser ? merchantHome() : loginForm();
document.getElementById("homeBtn").onclick = () => {
  cat = ""; cityFilter = ""; storeFilter = ""; favOnly = false; sortMode = ""; input.value = "";
  document.querySelectorAll(".cat").forEach(x => x.style.opacity = "1");
  document.getElementById("locationBtn").textContent = "📍 اختر موقعك ▾";
  draw();
  window.scrollTo({ top: 0, behavior: "smooth" });
  showToast("🏠 كل المنتجات");
};
document.getElementById("catsBtn").onclick = () => {
  const cats = [...document.querySelectorAll(".cat p")].map(x => x.textContent.trim());
  const choice = prompt("اكتب رقم التصنيف:\n" + cats.map((c, i) => (i + 1) + ". " + c).join("\n") + "\n0. كل التصنيفات", "0");
  if (choice === null) return;
  const n = Number(choice);
  cat = n >= 1 && n <= cats.length ? cats[n - 1] : "";
  document.querySelectorAll(".cat").forEach(x => x.style.opacity = (!cat || x.querySelector("p").textContent.trim() === cat) ? "1" : ".4");
  draw();
  box.scrollIntoView({ behavior: "smooth" });
};
document.getElementById("locationBtn").onclick = () => {
  const allCities = ["الخرطوم", "أم درمان", "بحري", "أمبدة", "كرري", "جبل أولياء", "عطبرة", "الدامر", "شندي", "بربر", "أبو حمد", "بورتسودان", "سواكن", "كسلا", "حلفا الجديدة", "القضارف", "ود مدني", "الحصاحيصا", "المناقل", "رفاعة", "سنار", "كوستي", "ربك", "الدويم", "القطينة", "الأبيض", "أم روابة", "الرهد", "نيالا", "الفاشر", "الجنينة", "زالنجي", "الضعين", "دنقلا", "كريمة", "مروي", "وادي حلفا"];
  const merchantCities = Object.values(merchants).map(m => (m.city || "").trim()).filter(Boolean);
  const cities = [...new Map(allCities.concat(merchantCities).map(c => [normCat(c), c])).values()];
  authBox.innerHTML = `<div style="position:absolute;bottom:0;right:0;left:0;background:#FFF9EF;border-radius:22px 22px 0 0;padding:20px;max-height:88%;overflow:auto" dir="rtl">
    <div style="display:flex;justify-content:space-between"><strong style="font-size:20px;color:#063F3C">📍 اختر مدينتك</strong><span id="closeCities" style="font-size:22px;cursor:pointer">✕</span></div>
    <div style="display:flex;flex-wrap:wrap;gap:10px;margin-top:16px">
      <button data-city="" style="border:0;background:#063F3C;color:#fff;border-radius:30px;padding:11px 18px;font-size:15px;font-weight:bold;font-family:Tahoma,Arial">كل المدن</button>
      ${cities.map(c => `<button data-city="${esc(c)}" style="border:1px solid #063F3C;background:${normCat(c) === normCat(cityFilter) ? "#C9A227" : "#fff"};color:#063F3C;border-radius:30px;padding:11px 18px;font-size:15px;font-weight:bold;font-family:Tahoma,Arial">${esc(c)}</button>`).join("")}
    </div>
  </div>`;
  authBox.style.display = "block";
  document.getElementById("closeCities").onclick = () => authBox.style.display = "none";
  authBox.querySelectorAll("[data-city]").forEach(b => b.onclick = () => {
    cityFilter = b.dataset.city;
    document.getElementById("locationBtn").textContent = cityFilter ? "📍 " + cityFilter + " ▾" : "📍 اختر موقعك ▾";
    authBox.style.display = "none";
    draw();
    box.scrollIntoView({ behavior: "smooth" });
    if (cityFilter && !box.innerHTML) showToast("لسه ما في منتجات في " + cityFilter);
  });
};
document.getElementById("bellBtn").onclick = () => {
  if (myMerchant && (myMerchant.status || "").trim() === "approved") return showOrders();
  showToast(currentUser ? "ما عندك إشعارات جديدة" : "سجل دخولك كتاجر عشان تشوف طلباتك");
}; 
// ===== الأزرار العائمة المنبثقة =====
const supportBtn = document.getElementById("supportBtn");
const floatBtns = [merchantBtn, adminBtn, supportBtn].filter(Boolean);
if (supportBtn) {
  supportBtn.style.position = "fixed";
  supportBtn.style.bottom = "208px";
  supportBtn.style.left = "0";
  supportBtn.style.right = "auto";
  supportBtn.style.zIndex = "190";
}
let floatOpen = false, floatTimer;
function collapseFloats() {
  floatOpen = false;
  floatBtns.forEach(b => {
    b.style.opacity = ".45";
    b.style.transform = "translateX(-55%)";
  });
}
function expandFloats() {
  floatOpen = true;
  floatBtns.forEach(b => {
    b.style.opacity = "1";
    b.style.transform = "translateX(0)";
  });
  clearTimeout(floatTimer);
  floatTimer = setTimeout(collapseFloats, 4000);
}
floatBtns.forEach(b => {
  b.style.left = "0";
  b.style.right = "auto";
  b.style.borderRadius = "0 30px 30px 0";
  b.style.transition = "transform .3s, opacity .3s";
  b.addEventListener("click", e => {
    if (!floatOpen) {
      e.stopImmediatePropagation();
      e.preventDefault();
      expandFloats();
    } else {
      clearTimeout(floatTimer);
      setTimeout(collapseFloats, 300);
    }
  }, true);
});
collapseFloats();
// ===== تحديث: خيارات + كوبون + توصيل + تقييم + بلاغ + مميز =====
let reviews = [];
const optsOf = p => String(p.options || "").split(",").map(x => x.trim()).filter(Boolean);
const ratingOf = mid => {
  const list = reviews.filter(r => r.merchant_id === mid);
  if (!list.length) return "";
  const avg = list.reduce((s, r) => s + Number(r.rating || 0), 0) / list.length;
  return "⭐ " + avg.toFixed(1) + " (" + list.length + ")";
};
async function loadReviews() {
  try {
    const r = await databases.listDocuments(DB, "reviews", [Query.limit(100), Query.orderDesc("$createdAt")]);
    reviews = r.documents;
    draw();
  } catch (e) {}
}
loadReviews();
cart.forEach(i => { if (!i.key) i.key = i.id + "|" + (i.variant || ""); });

draw = function() { 
  const q = input.value.trim();
  document.getElementById("clearStore").style.display = storeFilter ? "block" : "none";
  let list = products.filter(p => {
    const m = merchants[p.merchant_id];
    const ok = m && (m.status || "").trim() === "approved" && hasCredit(m);
    const hay = [p.name, p.description, p.category, m?.name, m?.city].join(" ");
    return ok && p.is_available !== false && (!storeFilter || p.merchant_id === storeFilter) && (!favOnly || favorites.includes(p.$id)) && (!cat || normCat(p.category) === normCat(cat)) && (!cityFilter || normCat(m.city) === normCat(cityFilter)) && hay.includes(q);
  });
  list = [...list].sort((a, b) => (b.is_featured ? 1 : 0) - (a.is_featured ? 1 : 0));
  if (sortMode === "low") list.sort((a, b) => Number(a.price) - Number(b.price));
  if (sortMode === "high") list.sort((a, b) => Number(b.price) - Number(a.price));
  status.textContent = list.length ? "" : (favOnly ? "ما عندك منتجات في المفضلة" : "ما لقينا منتج مطابق");
  box.innerHTML = list.map(p => {
    const m = merchants[p.merchant_id];
    const img = imgOf(p);
    const out = Number(p.stock || 0) <= 0;
    return `<div onclick="openProduct('${p.$id}')" style="cursor:pointer;position:relative">
      <button onclick="event.stopPropagation();toggleFav('${p.$id}')" style="position:absolute;top:8px;left:8px;z-index:2;width:38px;height:38px;border-radius:50%;border:0;background:rgba(255,255,255,.92);font-size:18px">${favorites.includes(p.$id) ? "❤️" : "🤍"}</button>
      ${p.is_featured ? `<span style="position:absolute;top:8px;right:8px;z-index:2;background:#C9A227;color:#063F3C;font-size:12px;font-weight:bold;padding:4px 10px;border-radius:20px">⭐ مميز</span>` : ""}
      ${img ? `<img src="${esc(img)}" onerror="this.remove()" style="width:100%;height:140px;object-fit:contain;background:#fff;border-radius:12px">` : `<div style="width:100%;height:140px;background:#EAF3F1;border-radius:12px;display:flex;align-items:center;justify-content:center;font-size:44px">🛍️</div>`}
      <h3 style="margin:10px 0 4px;color:#063F3C">${esc(p.name)}</h3>
      <p style="margin:0;color:#999;font-size:14px">${esc(p.category || "")}</p>
      <p style="margin:4px 0 0;color:#063F3C;font-size:13px">🏪 ${esc(m.name)} • ${esc(m.city || "")} ${ratingOf(p.merchant_id)}</p>
      ${discountOf(p) ? `<p style="margin:8px 0 0">${discountBadge(p)}</p>` : ""}
      <b style="display:block;margin:8px 0;color:#C9A227;font-size:18px">${money(p.price)} جنيه</b>
      ${out ? `<p style="color:#c0392b;font-size:13px;margin:0 0 8px">الكمية خلصت</p>` : ""}
      <button onclick="event.stopPropagation();addCart('${p.$id}')" ${out ? "disabled style='opacity:.5'" : ""}>أضف للسلة</button></div>`;
  }).join("");
}

window.addCart = (id, variant) => {
  const p = products.find(x => x.$id === id);
  if (!p) return;
  const opts = optsOf(p);
  if (opts.length && !variant) return openProduct(id);
  variant = variant || "";
  const key = id + "|" + variant;
  const inCart = cart.filter(i => i.id === id).reduce((s, i) => s + i.qty, 0);
  if (inCart >= Number(p.stock || 0)) return showToast("⚠️ دي كل الكمية المتوفرة");
  const found = cart.find(i => i.key === key);
  const m = merchants[p.merchant_id];
  if (found) found.qty++;
  else cart.push({ key, id, variant, name: p.name, price: Number(p.price), qty: 1, merchant_id: p.merchant_id || "", merchant: (m && m.name) || p.merchant_name || "", phone: (m && (m.whatsapp || m.phone)) || p.merchant_phone || "" });
  saveCart(); showToast("🛒 اتضاف للسلة: " + p.name + (variant ? " (" + variant + ")" : ""));
};

window.changeQty = (key, d) => {
  const item = cart.find(i => i.key === key);
  if (!item) return;
  const p = products.find(x => x.$id === item.id);
  const inCart = cart.filter(i => i.id === item.id).reduce((s, i) => s + i.qty, 0);
  if (d > 0 && p && inCart >= Number(p.stock || 0)) return showToast("⚠️ دي كل الكمية المتوفرة");
  item.qty += d;
  if (item.qty <= 0) cart = cart.filter(i => i.key !== key);
  saveCart(); drawCart();
};

const couponByMerchant = {};
drawCart = function() { 
  const items = document.getElementById("cartItems");
  if (!cart.length) { items.innerHTML = "<p style='text-align:center;color:#888'>سلتك فاضية، ضيف منتج أول</p>"; return; }
  const groups = {};
  cart.forEach(i => { const k = i.merchant_id || "x"; (groups[k] = groups[k] || []).push(i); });
  items.innerHTML = Object.entries(groups).map(([key, list]) => {
    const subtotal = list.reduce((s, i) => s + i.price * i.qty, 0);
    const fee = Math.max(0, Number(merchants[key]?.delivery_fee) || 0);
    return `<div style="margin-bottom:22px"><b style="color:#063F3C">🏪 ${esc(list[0].merchant || "تاجر سوقنا")}</b><div style="margin-top:10px">` +
    list.map(i => `<div style="background:#fff;border-radius:14px;padding:12px;margin-bottom:10px;display:flex;justify-content:space-between;align-items:center"><div><b style="color:#063F3C">${esc(i.name)}${i.variant ? " (" + esc(i.variant) + ")" : ""}</b><br><span style="color:#C9A227;font-weight:bold">${money(i.price * i.qty)} جنيه</span></div><div style="display:flex;gap:10px;align-items:center;font-size:18px"><button onclick="changeQty('${esc(i.key)}',1)" style="width:32px;height:32px;border-radius:50%;border:0;background:#EAF3F1">+</button><b>${i.qty}</b><button onclick="changeQty('${esc(i.key)}',-1)" style="width:32px;height:32px;border-radius:50%;border:0;background:#EAF3F1">−</button></div></div>`).join("") +
    `</div>
    <input data-coupon="${key}" placeholder="🎟️ عندك كوبون خصم؟ اكتبو هنا" value="${esc(couponByMerchant[key] || "")}" style="${inp};text-transform:uppercase">
    <div style="color:#555;margin:8px 0">المجموع: ${money(subtotal)} جنيه${fee ? " + توصيل " + money(fee) + " جنيه" : " • التوصيل مجاناً"}</div>
    <div style="font-weight:bold;color:#063F3C;margin:10px 0">الإجمالي قبل الخصم: ${money(subtotal + fee)} جنيه</div>
    <button onclick="checkout('${key}', this)" style="background:#25D366;color:#fff;border:0;width:100%;padding:14px;border-radius:12px;font-size:16px;font-weight:bold;font-family:Tahoma,Arial">اطلب واتساب</button></div>`;
  }).join("");
  items.querySelectorAll("[data-coupon]").forEach(el => el.oninput = () => couponByMerchant[el.dataset.coupon] = el.value.trim().toUpperCase());
}

window.checkout = async (mid, button) => {
  if (ordering) return;
  const items = cart.filter(i => i.merchant_id === mid);
  if (!items.length) return;
  const customer_name = (prompt("اسمك شنو؟", localStorage.getItem("souqna_name") || "") || "").trim().slice(0, 60);
  if (!customer_name) return alert("اكتب اسمك عشان التاجر يعرف الطلب من منو");
  localStorage.setItem("souqna_name", customer_name);
  const customer_phone = cleanPhone(prompt("رقم تلفونك؟", localStorage.getItem("souqna_phone") || "") || "");
  if (customer_phone.length < 10) return alert("اكتب رقم تلفون صاح عشان التاجر يتواصل معاك");
  localStorage.setItem("souqna_phone", customer_phone);
  ordering = true;
  if (button) { button.disabled = true; button.textContent = "جاري إرسال الطلب..."; }
  try {
    const r = await callFn({
      action: "createOrder", customer_name, customer_phone,
      coupon_code: couponByMerchant[mid] || "",
      items: items.map(i => ({ product_id: i.id, qty: i.qty, variant: i.variant || "" }))
    });
    cart = cart.filter(i => i.merchant_id !== mid);
    delete couponByMerchant[mid];
    saveCart(); drawCart();
    drawer.style.display = "none";
    const msg = `طلب جديد من سوقنا\nالزبون: ${customer_name}\nالتلفون: ${customer_phone}\nالمتجر: ${r.merchant_name}\n${r.lines.join("\n")}\nالمجموع: ${money(r.total)} جنيه`;
    location.href = waLink(r.whatsapp, msg);
  } catch (e) {
    alert("الطلب ما اتسجل في النظام: " + e.message);
    if (button) { button.disabled = false; button.textContent = "اطلب واتساب"; }
  } finally { ordering = false; }
};

window.openProduct = id => {
  const p = products.find(x => x.$id === id);
  if (!p) return;
  const m = merchants[p.merchant_id] || {};
  const img = imgOf(p);
  const out = Number(p.stock || 0) <= 0;
  const opts = optsOf(p);
  const storeReviews = reviews.filter(r => r.merchant_id === p.merchant_id);
  detailBox.innerHTML = `
    <div style="position:absolute;bottom:0;right:0;left:0;background:#FFF9EF;border-radius:22px 22px 0 0;padding:20px;max-height:90%;overflow:auto" dir="rtl">
      <div style="display:flex;justify-content:space-between;align-items:center">
        <strong style="font-size:20px;color:#063F3C">${esc(p.name)} ${p.is_featured ? "⭐" : ""}</strong>
        <span id="closeDetail" style="font-size:22px;cursor:pointer">✕</span>
      </div>
      ${img ? `<img src="${esc(img)}" onerror="this.remove()" style="width:100%;max-height:320px;object-fit:contain;border-radius:16px;background:#fff;margin-top:12px">` : ""}
      ${discountOf(p) ? `<p style="margin:14px 0 0">${discountBadge(p)} جنيه</p>` : ""}
      <b style="display:block;margin:8px 0 6px;color:#C9A227;font-size:24px">${money(p.price)} جنيه</b>
      <p style="margin:0;color:#063F3C">🏪 ${esc(m.name || p.merchant_name || "")}${m.city ? " • " + esc(m.city) : ""} ${ratingOf(p.merchant_id)}</p>
      <p style="margin:6px 0 0;color:#555;font-size:14px">${Number(m.delivery_fee) > 0 ? "🚚 رسوم التوصيل: " + money(m.delivery_fee) + " جنيه" : "🚚 التوصيل مجاناً"}</p>
      <p style="margin:6px 0 0;color:${out ? "#c0392b" : "#555"};font-size:14px">${out ? "❌ الكمية خلصت" : "المتوفر: " + p.stock}</p>
      ${p.description ? `<p style="margin:14px 0 0;color:#333;line-height:1.9;background:#fff;border-radius:14px;padding:14px">${esc(p.description)}</p>` : ""}
      ${opts.length ? `<p style="margin:14px 0 6px;color:#063F3C;font-weight:bold">اختار الخيار:</p><div style="display:flex;flex-wrap:wrap;gap:8px">${opts.map((o, i) => `<button data-opt="${esc(o)}" style="border:1px solid #063F3C;background:${i === 0 ? "#C9A227" : "#fff"};color:#063F3C;border-radius:30px;padding:10px 18px;font-weight:bold;font-family:Tahoma,Arial">${esc(o)}</button>`).join("")}</div>` : ""}
      <button id="detailAdd" style="${btn};${out ? "opacity:.5" : ""}" ${out ? "disabled" : ""}>🛒 أضف للسلة</button>
      <div style="display:flex;gap:8px">
        <button id="detailFav" style="${btn2};flex:1">${favorites.includes(id) ? "❤️ في المفضلة" : "🤍 المفضلة"}</button>
        <button id="detailShare" style="${btn2};flex:1">🔗 شارك المنتج</button>
      </div>
      <button id="detailStore" style="${btn2}">🏪 شوف كل منتجات المتجر</button>
      <button id="detailRate" style="${btn2}">⭐ قيّم المتجر</button>
      ${currentUser && currentUser.$id === ADMIN_ID ? `<button id="detailFeatured" style="${btn2}">${p.is_featured ? "⭐ شيل التمييز" : "⭐ ميّز المنتج"}</button>` : ""}
      <button id="detailReport" style="width:100%;padding:10px;margin-top:8px;border:0;background:none;color:#c0392b;font-size:14px;font-family:Tahoma,Arial">🚩 بلاغ عن المنتج دا</button>
      ${storeReviews.length ? `<p style="margin:16px 0 8px;color:#063F3C;font-weight:bold">تقييمات المتجر ${ratingOf(p.merchant_id)}</p>` + storeReviews.slice(0, 10).map(r => `<div style="background:#fff;border-radius:14px;padding:12px;margin-bottom:8px"><b style="color:#063F3C">${esc(r.customer_name)}</b> ${"⭐".repeat(Math.min(5, Number(r.rating) || 0))}${r.comment ? `<p style="margin:6px 0 0;color:#555">${esc(r.comment)}</p>` : ""}</div>`).join("") : ""}
    </div>`;
  detailBox.style.display = "block";
  let chosen = opts[0] || "";
  detailBox.querySelectorAll("[data-opt]").forEach(b => b.onclick = () => {
    chosen = b.dataset.opt;
    detailBox.querySelectorAll("[data-opt]").forEach(x => x.style.background = x === b ? "#C9A227" : "#fff");
  });
  document.getElementById("closeDetail").onclick = () => detailBox.style.display = "none";
  const addBtn = document.getElementById("detailAdd");
  if (addBtn && !out) addBtn.onclick = () => { addCart(id, chosen); detailBox.style.display = "none"; };
  document.getElementById("detailFav").onclick = () => { toggleFav(id); openProduct(id); };
  document.getElementById("detailShare").onclick = () => shareProduct(id);
  document.getElementById("detailStore").onclick = () => {
    storeFilter = p.merchant_id;
    detailBox.style.display = "none";
    draw();
    box.scrollIntoView({ behavior: "smooth" });
  };
  document.getElementById("detailRate").onclick = async () => {
    const customer_name = (prompt("اسمك شنو؟", localStorage.getItem("souqna_name") || "") || "").trim();
    if (!customer_name) return;
    const customer_phone = cleanPhone(prompt("رقم تلفونك العملت بيهو الطلب؟", localStorage.getItem("souqna_phone") || "") || "");
    if (customer_phone.length < 10) return alert("اكتب رقم التلفون العملت بيهو الطلب");
    const rating = Number(prompt("تقييمك كم نجمة؟ من 1 لـ 5", "5"));
    if (!(rating >= 1 && rating <= 5)) return alert("اختار رقم من 1 لـ 5");
    const comment = (prompt("رأيك في المتجر (اختياري)", "") || "").trim();
    try {
      await callFn({ action: "addReview", merchant_id: p.merchant_id, customer_name, customer_phone, rating, comment });
      localStorage.setItem("souqna_name", customer_name);
      localStorage.setItem("souqna_phone", customer_phone);
      await loadReviews();
      showToast("⭐ شكراً، اتسجل تقييمك");
      openProduct(id);
    } catch (e) { alert(e.message); }
  };
  document.getElementById("detailReport").onclick = async () => {
    const reason = (prompt("سبب البلاغ شنو؟") || "").trim();
    if (reason.length < 3) return;
    try {
      await callFn({ action: "addReport", product_id: id, reason, customer_phone: localStorage.getItem("souqna_phone") || "" });
      showToast("🚩 وصلنا بلاغك، شكراً");
    } catch (e) { alert("ما قدرنا نرسل البلاغ: " + e.message); }
  };
  const featBtn = document.getElementById("detailFeatured");
  if (featBtn) featBtn.onclick = async () => {
    try {
      await callFn({ action: "adminSetFeatured", product_id: id, is_featured: !p.is_featured });
      await refreshData();
      showToast(p.is_featured ? "اتشال التمييز" : "⭐ بقى منتج مميز");
      openProduct(id);
    } catch (e) { alert(e.message); }
  };
};
productForm = function(p) {
  const editing = !!p;
  const cats = [...new Set([...document.querySelectorAll(".cat p")].map(x => x.textContent.trim()).concat(products.map(x => x.category), p?.category || []).filter(Boolean))];
  showAuth(`
    <p style="font-size:18px;color:#063F3C"><b>${editing ? "✏️ تعديل منتج" : "➕ منتج جديد"}</b></p>
    <input id="pName" maxlength="80" placeholder="اسم المنتج" value="${esc(p?.name || "")}" style="${inp}">
    <input id="pPrice" type="number" min="1" placeholder="السعر بالجنيه" value="${esc(p?.price ?? "")}" style="${inp}">
    <input id="pOldPrice" type="number" min="0" placeholder="السعر قبل الخصم (اختياري)" value="${esc(p?.old_price || "")}" style="${inp}">
    <select id="pCategory" style="${inp}"><option value="">اختار التصنيف</option>${cats.map(c => `<option value="${esc(c)}" ${normCat(c) === normCat(p?.category) ? "selected" : ""}>${esc(c)}</option>`).join("")}</select>
    <input id="pStock" type="number" min="0" placeholder="الكمية المتوفرة" value="${esc(p?.stock ?? "")}" style="${inp}">
    <input id="pOptions" maxlength="500" placeholder="الخيارات مفصولة بفاصلة، مثال: صغير, وسط, كبير (اختياري)" value="${esc(p?.options || "")}" style="${inp}">
    <label style="display:block;background:#fff;border:2px dashed #063F3C;border-radius:12px;padding:16px;text-align:center;color:#063F3C;font-weight:bold;margin:6px 0;cursor:pointer">📷 اختار صورة المنتج من المعرض<input id="pImageFile" type="file" accept="image/jpeg,image/png,image/webp" style="display:none"></label>
    <img id="pPreview" style="display:none;width:100%;max-height:220px;object-fit:contain;border-radius:12px;background:#fff">
    <textarea id="pDesc" maxlength="1000" placeholder="وصف المنتج (اختياري)" style="${inp}">${esc(p?.description || "")}</textarea>
    <button id="doSaveProduct" style="${btn}">${editing ? "حفظ التعديل" : "نشر المنتج"}</button>
    ${editing ? `<button id="doDeleteProduct" style="${btnDanger}">🗑️ حذف المنتج</button>` : ""}
    <button id="backHome" style="${btn2}">رجوع</button>`);
  const preview = document.getElementById("pPreview");
  const fileInput = document.getElementById("pImageFile");
  let imageUrl = p ? imgOf(p) : "";
  if (imageUrl) { preview.src = imageUrl; preview.style.display = "block"; }
  preview.onerror = () => preview.style.display = "none";
  fileInput.addEventListener("change", () => {
    const file = fileInput.files[0];
    if (file) { preview.src = URL.createObjectURL(file); preview.style.display = "block"; }
  });
  document.getElementById("backHome").onclick = editing ? showMyProducts : merchantHome;
  document.getElementById("doSaveProduct").onclick = async e => {
    const name = document.getElementById("pName").value.trim();
    const price = Math.round(Number(document.getElementById("pPrice").value));
    const oldPrice = Math.round(Number(document.getElementById("pOldPrice").value) || 0);
    const stock = Math.max(0, Math.round(Number(document.getElementById("pStock").value) || 0));
    if (!name || !(price > 0)) return alert("اكتب اسم المنتج وسعر صاح");
    if (oldPrice && oldPrice <= price) return alert("السعر قبل الخصم لازم يكون أكبر من السعر الحالي");
    const rawFile = fileInput.files[0];
    if (rawFile && !["image/jpeg", "image/png", "image/webp"].includes(rawFile.type)) return alert("اختار صورة jpg أو png أو webp بس");
    const saveBtn = e.target;
    saveBtn.disabled = true;
    try {
      if (rawFile) {
        saveBtn.textContent = "جاري رفع الصورة...";
        const file = await compressImage(rawFile);
        if (file.size > 3 * 1024 * 1024) throw new Error("الصورة أكبر من 3MB");
        const uploaded = await storage.createFile(BUCKET, ID.unique(), file,
          [Permission.read(Role.any()), Permission.delete(Role.user(currentUser.$id))]);
        imageUrl = `https://fra.cloud.appwrite.io/v1/storage/buckets/${BUCKET}/files/${uploaded.$id}/view?project=6b28fc320004d0ac395c`;
      }
      saveBtn.textContent = "جاري الحفظ...";
      await callFn({
        action: "saveProduct",
        product_id: editing ? p.$id : "",
        name, price, stock,
        old_price: oldPrice > price ? oldPrice : 0,
        category: document.getElementById("pCategory").value.trim(),
        description: document.getElementById("pDesc").value.trim(),
        options: document.getElementById("pOptions").value.trim(),
        image_id: imageUrl
      });
      await refreshData();
      showToast(editing ? "✅ اتعدل المنتج" : "✅ اتنشر المنتج: " + name);
      editing ? showMyProducts() : merchantHome();
    } catch (err) {
      alert("ما قدرنا نحفظ المنتج: " + err.message);
      saveBtn.disabled = false;
      saveBtn.textContent = editing ? "حفظ التعديل" : "نشر المنتج";
    }
  };
  if (editing) document.getElementById("doDeleteProduct").onclick = async () => {
    if (!confirm("متأكد داير تحذف " + p.name + "؟")) return;
    try {
      await callFn({ action: "deleteProduct", product_id: p.$id });
      await refreshData();
      showToast("🗑️ اتحذف المنتج");
      showMyProducts();
    } catch (err) { alert("ما قدرنا نحذف: " + err.message); }
  };
}

async function showCoupons() {
  showAuth(`<p style="color:#555">جاري جلب كوبوناتك...</p>`);
  try {
    const r = await callFn({ action: "myCoupons" });
    const list = r.coupons || [];
    showAuth(`<p style="font-size:18px;color:#063F3C"><b>🎟️ كوبونات الخصم</b></p>
      <input id="cCode" maxlength="50" placeholder="كود الكوبون، مثال: SOUQNA10" style="${inp};text-transform:uppercase">
      <input id="cPercent" type="number" min="1" max="90" placeholder="نسبة الخصم %" style="${inp}">
      <button id="doSaveCoupon" style="${btn}">إضافة الكوبون</button>` +
      (list.length ? list.map(c => `<div style="background:#fff;border-radius:14px;padding:12px;margin-top:10px;display:flex;justify-content:space-between;align-items:center"><div><b style="color:#063F3C">${esc(c.code)}</b><br><span style="color:#C9A227;font-weight:bold">خصم ${c.percent}%</span></div><button data-del-coupon="${c.$id}" style="border:1px solid #c0392b;background:#fff;color:#c0392b;border-radius:10px;padding:9px 14px;font-weight:bold;font-family:Tahoma,Arial">حذف</button></div>`).join("") : `<p style="color:#555;margin-top:12px">ما عندك كوبونات لسه.</p>`) +
      `<button id="backHome" style="${btn2}">رجوع</button>`);
    document.getElementById("backHome").onclick = merchantHome;
    document.getElementById("doSaveCoupon").onclick = async e => {
      e.target.disabled = true;
      try {
        await callFn({ action: "saveCoupon", code: document.getElementById("cCode").value, percent: document.getElementById("cPercent").value });
        showToast("🎟️ اتعمل الكوبون");
        showCoupons();
      } catch (err) { alert(err.message); e.target.disabled = false; }
    };
    authBox.querySelectorAll("[data-del-coupon]").forEach(b => b.onclick = async () => {
      if (!confirm("تحذف الكوبون دا؟")) return;
      try { await callFn({ action: "deleteCoupon", coupon_id: b.dataset.delCoupon }); showCoupons(); }
      catch (err) { alert(err.message); }
    });
  } catch (e) { alert("ما قدرنا نجيب الكوبونات: " + e.message); merchantHome(); }
}

merchantHome = function() {
  if (!myMerchant) {
    showAuth(`<p style="color:#063F3C">حسابك موجود، باقي تكمل بيانات متجرك:</p><input id="cStore" maxlength="60" placeholder="اسم المتجر" style="${inp}"><input id="cCity" maxlength="60" placeholder="المدينة / الحي" style="${inp}"><input id="cPhone" type="tel" placeholder="رقم الواتساب" style="${inp}"><button id="doComplete" style="${btn}">إكمال تسجيل المتجر</button><button id="doLogout" style="${btn2}">تسجيل الخروج</button>`);
    document.getElementById("doComplete").onclick = async e => {
      const name = document.getElementById("cStore").value.trim();
      const city = document.getElementById("cCity").value.trim();
      const phone = cleanPhone(document.getElementById("cPhone").value);
      if (!name || !city || phone.length < 10) return alert("املأ كل الخانات صاح");
      e.target.disabled = true;
      try {
        await callFn({ action: "registerMerchant", name, city, phone });
        await loadMe(); merchantHome();
      } catch (err) { alert("ما قدرنا نكمل التسجيل: " + err.message); e.target.disabled = false; }
    };
  } else {
    const approved = (myMerchant.status || "").trim() === "approved";
    const lowBalance = approved && !(myBalance == null ? hasCredit(myMerchant) : Number(myBalance) > 0);
    showAuth(`<p style="font-size:18px;color:#063F3C"><b>${esc(myMerchant.name)}</b> • ${esc(myMerchant.city || "")} ${ratingOf(myMerchant.$id)}</p><p style="color:#555">${approved ? "✅ متجرك موافق عليهو وشغال" : "⏳ متجرك في انتظار الموافقة"}</p><p style="color:#555">رصيدك: <b>${myBalance == null ? "—" : money(myBalance) + " جنيه"}</b> • رسوم التوصيل: <b>${Number(myMerchant.delivery_fee) > 0 ? money(myMerchant.delivery_fee) + " جنيه" : "مجاناً"}</b></p>${lowBalance ? `<p style="color:#c0392b">⚠️ رصيدك خلص، منتجاتك ما حتظهر للزبائن لحدي ما تشحن</p>` : ""}${approved ? `<button id="goAddProduct" style="${btn}">➕ إضافة منتج</button><button id="goMyProducts" style="${btn2}">📦 منتجاتي</button><button id="goOrders" style="${btn2}">🧾 طلباتي وتأكيدها</button><button id="goCoupons" style="${btn2}">🎟️ كوبونات الخصم</button><button id="goDeliveryFee" style="${btn2}">🚚 رسوم التوصيل</button><button id="shareMyStore" style="${btn2}">🔗 شارك رابط متجري</button>` : ""}<button id="doLogout" style="${btn2}">تسجيل الخروج</button>`);
    if (approved) {
      document.getElementById("goAddProduct").onclick = () => productForm(null);
      document.getElementById("goMyProducts").onclick = showMyProducts;
      document.getElementById("goOrders").onclick = showOrders;
      document.getElementById("goCoupons").onclick = showCoupons;
      document.getElementById("goDeliveryFee").onclick = async () => {
        const answer = prompt("رسوم التوصيل كم جنيه؟ اكتب 0 لو التوصيل مجاناً", String(Number(myMerchant.delivery_fee) || 0));
        if (answer === null) return;
        try {
          const r = await callFn({ action: "setDeliveryFee", delivery_fee: answer });
          myMerchant.delivery_fee = r.delivery_fee;
          await refreshData();
          showToast("🚚 اتحدثت رسوم التوصيل");
          merchantHome();
        } catch (err) { alert(err.message); }
      };
      document.getElementById("shareMyStore").onclick = () => shareText(myMerchant.name, "شوف منتجات " + myMerchant.name + " في سوقنا", storeLink(myMerchant.$id));
    }
  }
  document.getElementById("doLogout").onclick = async () => {
    await account.deleteSession("current");
    currentUser = null; myMerchant = null;
    merchantBtn.textContent = "🏪 أنا تاجر";
    authBox.style.display = "none";
  };
}
draw();
// ===== شحن المحفظة ببنكك =====
const PAY = {
  bank: "بنكك",
  account: "6731181",
  name: "مصعب محمد احمد عبدالقادر",
  whatsapp: "249997324269",
  min: 5000
};

function topupBox() {
  return `
  <div style="background:#EAF3F1;border:2px solid #063F3C;border-radius:16px;padding:16px;margin-top:14px">
    <b style="color:#063F3C;font-size:17px">💰 اشحن محفظتك عشان متجرك يشتغل</b>
    <p style="color:#555;line-height:1.9;margin:10px 0">
      حوّل في <b>${PAY.bank}</b> لحساب:<br>
      <b style="font-size:24px;color:#063F3C;letter-spacing:1px">${PAY.account}</b>
      <button id="copyAccount" style="border:1px solid #063F3C;background:#fff;color:#063F3C;border-radius:10px;padding:6px 12px;font-weight:bold;font-family:Tahoma,Arial;margin-right:8px">نسخ</button><br>
      الاسم: <b>${PAY.name}</b><br>
      أقل مبلغ شحن: <b>${money(PAY.min)} جنيه</b>، والعمولة بتتخصم من رصيدك مع كل طلب مؤكد بس.
    </p>
    <input id="topupAmount" type="number" min="${PAY.min}" value="${PAY.min}" placeholder="المبلغ الحوّلتو" style="${inp}">
    <button id="doTopup" style="width:100%;padding:14px;margin-top:6px;border:0;border-radius:12px;background:#25D366;color:#fff;font-size:16px;font-weight:bold;font-family:Tahoma,Arial">✅ حوّلت، أرسل الإشعار</button>
    <p style="color:#888;font-size:13px;margin:10px 0 0">بعد ما ترسل الإشعار ونتأكد من التحويل، محفظتك بتتشحن ومتجرك بيشتغل طوالي.</p>
  </div>`;
}

function bindTopup() {
  const copyBtn = document.getElementById("copyAccount");
  if (copyBtn) copyBtn.onclick = async () => {
    try { await navigator.clipboard.writeText(PAY.account); showToast("📋 اتنسخ رقم الحساب"); }
    catch (e) { prompt("انسخ رقم الحساب:", PAY.account); }
  };
  const topupBtn = document.getElementById("doTopup");
  if (topupBtn) topupBtn.onclick = async () => {
    const amount = Math.round(Number(document.getElementById("topupAmount").value) || 0);
    if (amount < PAY.min) return alert("أقل مبلغ شحن " + money(PAY.min) + " جنيه");
    topupBtn.disabled = true;
    topupBtn.textContent = "جاري تسجيل الطلب...";
    try {
      await callFn({ action: "requestTopup", amount });
      const msg = "إشعار شحن سوقنا 💰\nالمتجر: " + myMerchant.name +
        "\nالمدينة: " + (myMerchant.city || "") +
        "\nرقم التاجر: " + (myMerchant.phone || "") +
        "\nالمبلغ: " + money(amount) + " جنيه\nحوّلت في بنكك لحساب " + PAY.account +
        "\nبرسل ليك صورة الإشعار هسي 👇";
      location.href = waLink(PAY.whatsapp, msg);
    } catch (e) {
      alert("ما قدرنا نسجل طلب الشحن: " + e.message);
      topupBtn.disabled = false;
      topupBtn.textContent = "✅ حوّلت، أرسل الإشعار";
    }
  };
}

merchantHome = function() {
 if (!myMerchant) {
    showAuth(`<p style="color:#063F3C">حسابك موجود، باقي تكمل بيانات متجرك:</p><input id="cStore" maxlength="60" placeholder="اسم المتجر" style="${inp}"><input id="cCity" maxlength="60" placeholder="المدينة / الحي" style="${inp}"><input id="cPhone" type="tel" placeholder="رقم الواتساب" style="${inp}"><button id="doComplete" style="${btn}">إكمال تسجيل المتجر</button><button id="doLogout" style="${btn2}">تسجيل الخروج</button>`);
    document.getElementById("doComplete").onclick = async e => {
      const name = document.getElementById("cStore").value.trim();
      const city = document.getElementById("cCity").value.trim();
      const phone = cleanPhone(document.getElementById("cPhone").value);
      if (!name || !city || phone.length < 10) return alert("املأ كل الخانات صاح");
      e.target.disabled = true;
      try {
        await callFn({ action: "registerMerchant", name, city, phone });
        await loadMe(); merchantHome();
      } catch (err) { alert("ما قدرنا نكمل التسجيل: " + err.message); e.target.disabled = false; }
    };
  } else {
    const approved = (myMerchant.status || "").trim() === "approved";
    const lowBalance = !(myBalance == null ? hasCredit(myMerchant) : Number(myBalance) > 0);
    showAuth(`<p style="font-size:18px;color:#063F3C"><b>${esc(myMerchant.name)}</b> • ${esc(myMerchant.city || "")} ${ratingOf(myMerchant.$id)}</p>
      <p style="color:#555">${approved ? "✅ متجرك موافق عليهو وشغال" : "⏳ متجرك بيشتغل أول ما تشحن محفظتك"}</p>
      <p style="color:#555">رصيدك: <b>${myBalance == null ? "—" : money(myBalance) + " جنيه"}</b> • رسوم التوصيل: <b>${Number(myMerchant.delivery_fee) > 0 ? money(myMerchant.delivery_fee) + " جنيه" : "مجاناً"}</b></p>
      ${approved && lowBalance ? `<p style="color:#c0392b">⚠️ رصيدك خلص، منتجاتك ما حتظهر للزبائن لحدي ما تشحن</p>` : ""}
      ${approved ? `<button id="goAddProduct" style="${btn}">➕ إضافة منتج</button><button id="goMyProducts" style="${btn2}">📦 منتجاتي</button><button id="goOrders" style="${btn2}">🧾 طلباتي وتأكيدها</button><button id="goCoupons" style="${btn2}">🎟️ كوبونات الخصم</button><button id="goDeliveryFee" style="${btn2}">🚚 رسوم التوصيل</button><button id="shareMyStore" style="${btn2}">🔗 شارك رابط متجري</button>` : ""}
      ${(!approved || lowBalance) ? topupBox() : `<button id="goTopup" style="${btn2}">💰 شحن المحفظة</button><div id="topupArea"></div>`}
      <button id="doLogout" style="${btn2}">تسجيل الخروج</button>`);
    bindTopup();
    const goTopup = document.getElementById("goTopup");
    if (goTopup) goTopup.onclick = () => {
      document.getElementById("topupArea").innerHTML = topupBox();
      goTopup.style.display = "none";
      bindTopup();
    };
    if (approved) {
      document.getElementById("goAddProduct").onclick = () => productForm(null);
      document.getElementById("goMyProducts").onclick = showMyProducts;
      document.getElementById("goOrders").onclick = showOrders;
      document.getElementById("goCoupons").onclick = showCoupons;
      document.getElementById("goDeliveryFee").onclick = async () => {
        const answer = prompt("رسوم التوصيل كم جنيه؟ اكتب 0 لو التوصيل مجاناً", String(Number(myMerchant.delivery_fee) || 0));
        if (answer === null) return;
        try {
          const r = await callFn({ action: "setDeliveryFee", delivery_fee: answer });
          myMerchant.delivery_fee = r.delivery_fee;
          await refreshData();
          showToast("🚚 اتحدثت رسوم التوصيل");
          merchantHome();
        } catch (err) { alert(err.message); }
      };
      document.getElementById("shareMyStore").onclick = () => shareText(myMerchant.name, "شوف منتجات " + myMerchant.name + " في سوقنا", storeLink(myMerchant.$id));
    }
  }
  document.getElementById("doLogout").onclick = async () => {
    await account.deleteSession("current");
    currentUser = null; myMerchant = null;
    merchantBtn.textContent = "🏪 أنا تاجر";
    authBox.style.display = "none";
  };
}

showAdmin = async function() {
  showAuth(`<p style="color:#555">جاري جلب البيانات...</p>`);
  try {
    const r = await callFn({ action: "adminList" });
    const list = r.merchants || [];
    const topups = r.topups || [];
    const reports = r.reports || [];
    const pending = list.filter(m => (m.status || "").trim() !== "approved").length;
    showAuth(`<p style="font-size:18px;color:#063F3C"><b>👑 لوحة الأدمن</b> <span style="color:#555;font-size:14px">(${list.length} تاجر${pending ? "، " + pending + " منتظر" : ""})</span></p>` +
      (topups.length ? `<p style="color:#c0392b;font-weight:bold">💰 طلبات شحن منتظرة (${topups.length})</p>` + topups.map(t => `
        <div style="background:#FFF3CD;border:2px solid #C9A227;border-radius:14px;padding:14px;margin-bottom:12px">
          <b style="color:#063F3C">${esc(t.merchant_name || "")}</b>
          <p style="color:#555;margin:6px 0">المبلغ: <b style="font-size:18px">${money(t.amount)} جنيه</b> • واتساب: <a href="${waLink(t.phone)}" style="color:#25D366;font-weight:bold">${esc(t.phone || "")}</a></p>
          <div style="display:flex;gap:8px;margin-top:10px">
            <button data-approve-topup="${t.$id}" style="flex:1;border:0;background:#063F3C;color:#fff;border-radius:10px;padding:12px;font-weight:bold;font-family:Tahoma,Arial">✅ وصل التحويل، اشحن</button>
            <button data-reject-topup="${t.$id}" style="flex:1;border:1px solid #c0392b;background:#fff;color:#c0392b;border-radius:10px;padding:12px;font-weight:bold;font-family:Tahoma,Arial">❌ ما وصل</button>
          </div>
        </div>`).join("") : "") +
      (reports.length ? `<p style="color:#c0392b;font-weight:bold">🚩 بلاغات (${reports.length})</p>` + reports.map(x => {
        const p = products.find(y => y.$id === x.product_id);
        return `<div style="background:#fff;border-radius:14px;padding:12px;margin-bottom:10px">
          <b style="color:#063F3C">${esc(p ? p.name : x.product_id)}</b>
          <p style="color:#555;margin:6px 0">${esc(x.reason || "")}${x.customer_phone ? " • " + esc(x.customer_phone) : ""}</p>
          <button data-delete-report="${x.$id}" style="border:1px solid #063F3C;background:#fff;color:#063F3C;border-radius:10px;padding:9px 14px;font-weight:bold;font-family:Tahoma,Arial">تم التعامل معاهو</button>
        </div>`;
      }).join("") : "") +
      (list.length ? list.map(m => {
        const st = (m.status || "").trim();
        return `<div style="background:#fff;border-radius:14px;padding:14px;margin-bottom:12px">
          <b style="color:#063F3C">${esc(m.name)}</b> <span style="color:#999;font-size:13px">• ${esc(m.city || "")}</span>
          <p style="color:#555;margin:6px 0">الحالة: ${st === "approved" ? "✅ موافق" : st === "suspended" ? "⛔ موقوف" : "⏳ منتظر الشحن"} • الرصيد: <b>${money(m.balance)} جنيه</b> • العمولة: ${m.commission_rate ?? 3}%</p>
          <p style="color:#555;margin:6px 0">واتساب: <a href="${waLink(m.whatsapp || m.phone)}" style="color:#25D366;font-weight:bold">${esc(m.phone || "")}</a></p>
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">
            ${st !== "approved" ? `<button data-approve="${m.$id}" style="flex:1;border:0;background:#063F3C;color:#fff;border-radius:10px;padding:11px;font-weight:bold;font-family:Tahoma,Arial">✅ موافقة</button>` : `<button data-suspend="${m.$id}" style="flex:1;border:1px solid #c0392b;background:#fff;color:#c0392b;border-radius:10px;padding:11px;font-weight:bold;font-family:Tahoma,Arial">⛔ إيقاف</button>`}
            <button data-charge="${m.$id}" data-name="${esc(m.name)}" style="flex:1;border:0;background:#C9A227;color:#063F3C;border-radius:10px;padding:11px;font-weight:bold;font-family:Tahoma,Arial">💰 شحن رصيد</button>
            <button data-rate="${m.$id}" data-name="${esc(m.name)}" style="flex:1;border:1px solid #063F3C;background:#fff;color:#063F3C;border-radius:10px;padding:11px;font-weight:bold;font-family:Tahoma,Arial">٪ العمولة</button>
          </div>
        </div>`;
      }).join("") : `<p style="color:#555">ما في تجار مسجلين لسه.</p>`));
    authBox.querySelectorAll("[data-approve-topup]").forEach(b => b.onclick = async () => {
      if (!confirm("متأكد التحويل وصلك في بنكك؟")) return;
      b.disabled = true; b.textContent = "جاري الشحن...";
      try {
        const x = await callFn({ action: "adminApproveTopup", topup_id: b.dataset.approveTopup });
        await refreshData();
        showToast("💰 اتشحن " + money(x.amount) + " لـ " + x.merchant_name);
        showAdmin();
      } catch (e) { alert("ما قدرنا نشحن: " + e.message); showAdmin(); }
    });
    authBox.querySelectorAll("[data-reject-topup]").forEach(b => b.onclick = async () => {
      if (!confirm("ترفض طلب الشحن دا؟")) return;
      try { await callFn({ action: "adminRejectTopup", topup_id: b.dataset.rejectTopup }); showAdmin(); }
      catch (e) { alert(e.message); }
    });
    authBox.querySelectorAll("[data-delete-report]").forEach(b => b.onclick = async () => {
      try { await callFn({ action: "adminDeleteReport", report_id: b.dataset.deleteReport }); showAdmin(); }
      catch (e) { alert(e.message); }
    });
    const update = async (id, data, msg) => {
      try {
        await callFn({ action: "adminUpdateMerchant", merchant_id: id, ...data });
        await refreshData();
        showToast(msg);
        showAdmin();
      } catch (e) { alert("ما قدرنا ننفذ: " + e.message); }
    };
    authBox.querySelectorAll("[data-approve]").forEach(b => b.onclick = () => update(b.dataset.approve, { status: "approved" }, "✅ تمت الموافقة"));
    authBox.querySelectorAll("[data-suspend]").forEach(b => b.onclick = () => { if (confirm("توقف التاجر دا؟ منتجاتو حتختفي")) update(b.dataset.suspend, { status: "suspended" }, "⛔ اتوقف التاجر"); });
    authBox.querySelectorAll("[data-charge]").forEach(b => b.onclick = () => {
      const amount = Math.round(Number(prompt("تشحن كم جنيه لـ " + b.dataset.name + "؟ (بالسالب للخصم)", "5000")));
      if (amount) update(b.dataset.charge, { add_balance: amount }, "💰 اتشحن " + money(amount) + " جنيه");
    });
    authBox.querySelectorAll("[data-rate]").forEach(b => b.onclick = () => {
      const answer = prompt("عمولة " + b.dataset.name + " كم في المية؟", "3");
      if (answer === null || !answer.trim()) return;
      const rate = Number(answer);
      if (rate >= 0 && rate <= 50) update(b.dataset.rate, { commission_rate: rate }, "٪ بقت العمولة " + rate + "%");
    });
  } catch (e) { alert("ما قدرنا نفتح لوحة الأدمن: " + e.message); }
}
adminBtn.onclick = showAdmin;
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js');
}

let deferredPrompt;
const btn = document.getElementById('installBtn');

window.addEventListener('beforeinstallprompt', e => {
  e.preventDefault();
  deferredPrompt = e;
  btn.style.display = 'block';
});

btn.addEventListener('click', async () => {
  if (!deferredPrompt) return;
  deferredPrompt.prompt();
  await deferredPrompt.userChoice;
  deferredPrompt = null;
  btn.style.display = 'none';
});

window.addEventListener('appinstalled', () => {
  btn.style.display = 'none';
});
