const $ = id => document.getElementById(id);
let products = [], fees = DEFAULT_DELIVERY, cart = LS.get("fw_cart", []); // [{id,qty}]

const waLink = t => `https://wa.me/${CONFIG.WHATSAPP}` + (t ? `?text=${encodeURIComponent(t)}` : "");
const saveCart = () => { LS.set("fw_cart", cart); renderCart(); };
const findP = id => products.find(p => String(p.id) === String(id));
function toast(t) { const el = $("toast") || document.body.appendChild(Object.assign(document.createElement("div"), { id: "toast", className: "toast" })); el.textContent = t; el.style.display = "block"; clearTimeout(el._t); el._t = setTimeout(() => el.style.display = "none", 2200); }

/* ----- المنتجات ----- */
function renderProducts(list = products) {
  $("grid").innerHTML = list.length ? list.map(p => {
    const out = p.stock <= 0;
    return `<article class="card">
      <div class="pimg">${p.img ? `<img src="${esc(p.img)}" alt="${esc(p.name)}" loading="lazy">` : ""}<span class="tag ${out ? "out" : ""}">${out ? "نفد" : "متوفر"}</span></div>
      <h3>${esc(p.name)}</h3>
      <div class="price">${Number(p.price).toLocaleString("en-US")} <small>DA</small></div>
      <button class="order" data-id="${esc(p.id)}" ${out ? "disabled" : ""}>${out ? "غير متوفر" : "أطلب الآن 🛒"}</button>
    </article>`;
  }).join("") : '<div class="empty">ما لقينا ساعة بهذا الاسم.</div>';
}
$("grid").addEventListener("click", e => {
  const b = e.target.closest(".order"); if (!b) return;
  addToCart(b.dataset.id); openCart();
});
$("search").addEventListener("input", e => {
  const q = e.target.value.trim().toLowerCase();
  renderProducts(products.filter(p => p.name.toLowerCase().includes(q)));
});

/* ----- السلة ----- */
function addToCart(id, d = 1) {
  const p = findP(id); if (!p) return;
  const it = cart.find(c => String(c.id) === String(id));
  const next = (it ? it.qty : 0) + d;
  if (next > p.stock) { toast("الكمية المتوفرة: " + p.stock); return; }
  if (next > 10) { toast("الحد الأقصى 10 قطع"); return; }
  if (it) it.qty = next; else cart.push({ id: p.id, qty: 1 });
  cart = cart.filter(c => c.qty > 0); saveCart();
}
const subtotal = () => cart.reduce((s, c) => s + (findP(c.id)?.price || 0) * c.qty, 0);

function renderCart() {
  cart = cart.filter(c => findP(c.id));
  $("cartCount").textContent = cart.reduce((s, c) => s + c.qty, 0);
  $("cartItems").innerHTML = cart.length ? cart.map(c => {
    const p = findP(c.id);
    return `<div class="ci"><img src="${esc(p.img || "")}" alt=""><div><b>${esc(p.name)}</b><span>${money(p.price * c.qty)}</span>
      <div class="qty"><button data-d="-1" data-id="${esc(p.id)}" aria-label="أنقص">−</button><span>${c.qty}</span><button data-d="1" data-id="${esc(p.id)}" aria-label="زد">+</button></div></div>
      <button class="rm" data-rm="${esc(p.id)}" aria-label="حذف">🗑</button></div>`;
  }).join("") : '<div class="empty">السلة فارغة. اختر ساعتك المفضلة 👌</div>';
  $("cartSub").textContent = money(subtotal());
  $("checkoutBtn").disabled = !cart.length;
}
$("cartItems").addEventListener("click", e => {
  const q = e.target.closest("[data-d]"), r = e.target.closest("[data-rm]");
  if (q) addToCart(q.dataset.id, Number(q.dataset.d));
  if (r) { cart = cart.filter(c => String(c.id) !== r.dataset.rm); saveCart(); }
});
const openCart = () => { $("drawer").classList.add("open"); $("shade").classList.add("open"); };
const closeCart = () => { $("drawer").classList.remove("open"); $("shade").classList.remove("open"); };
$("cartBtn").onclick = openCart; $("closeCart").onclick = closeCart; $("shade").onclick = closeCart;

/* ----- إتمام الطلب ----- */
$("wilaya").innerHTML = '<option value="">اختر الولاية</option>' + WILAYAS.map((w, i) => `<option value="${esc(w)}">${String(i + 1).padStart(2, "0")} - ${esc(w)}</option>`).join("");
function updateSummary() {
  const fee = fees[$("delivery").value], sub = subtotal();
  $("sSub").textContent = money(sub); $("sFee").textContent = money(fee); $("sTotal").textContent = money(sub + fee);
}
$("delivery").onchange = updateSummary;
$("checkoutBtn").onclick = () => {
  closeCart(); $("boxForm").hidden = false; $("boxOk").hidden = true; $("err").textContent = "";
  updateSummary(); $("modal").classList.add("open"); $("name").focus();
};
const closeModal = () => $("modal").classList.remove("open");
$("closeModal").onclick = closeModal; $("okClose").onclick = closeModal;
$("modal").onclick = e => { if (e.target === $("modal")) closeModal(); };
document.addEventListener("keydown", e => { if (e.key === "Escape") { closeModal(); closeCart(); } });

const phoneOk = v => /^0[567]\d{8}$/.test(v.replace(/[\s.\-]/g, ""));
$("orderForm").addEventListener("submit", async e => {
  e.preventDefault();
  const o = { name: $("name").value.trim(), phone: $("phone").value.replace(/[\s.\-]/g, ""), wilaya: $("wilaya").value, commune: $("commune").value.trim(), address: $("address").value.trim(), delivery: $("delivery").value, items: cart.map(c => ({ id: c.id, qty: c.qty })) };
  ["name", "phone", "wilaya", "commune"].forEach(i => $(i).classList.remove("bad"));
  const bad = !o.name ? "name" : !phoneOk(o.phone) ? "phone" : !o.wilaya ? "wilaya" : !o.commune ? "commune" : "";
  if (bad) { $(bad).classList.add("bad"); $("err").textContent = { name: "اكتب الاسم واللقب.", phone: "رقم الهاتف غير صحيح (مثال: 0555123456).", wilaya: "اختر الولاية.", commune: "اكتب البلدية." }[bad]; return; }
  $("submitBtn").disabled = true; $("err").textContent = "";
  try {
    const r = await API.placeOrder(o);
    cart = []; saveCart(); $("orderForm").reset();
    $("okNum").textContent = "#" + r.num; $("okTotal").textContent = money(r.total);
    $("boxForm").hidden = true; $("boxOk").hidden = false;
    await loadProducts(); // تحديث المخزون
  } catch (ex) { $("err").textContent = ex.message || "تعذر إرسال الطلب، حاول مرة أخرى."; }
  $("submitBtn").disabled = false;
});

/* ----- بدء التشغيل ----- */
$("shopBtn").onclick = $("promoBtn").onclick = () => $("products").scrollIntoView({ behavior: "smooth" });
document.querySelectorAll("[data-wa]").forEach(a => { a.href = waLink("السلام عليكم، عندي استفسار عن الساعات."); a.target = "_blank"; a.rel = "noopener"; });

async function loadProducts() {
  try { products = await API.products(); fees = await API.delivery(); }
  catch { $("grid").innerHTML = '<div class="empty">تعذر تحميل المنتجات. تحقق من الإعدادات.</div>'; return; }
  renderProducts(); renderCart();
}
loadProducts();
