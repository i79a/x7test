/* ===== الإعدادات ===== */
const CONFIG = {
  SUPABASE_URL: "",   // مثال: https://abcd1234.supabase.co  (فارغ = وضع تجريبي محلي)
  SUPABASE_KEY: "",   // anon public key من Supabase
  WHATSAPP: "213XXXXXXXXX" // رقمك الدولي بلا + (للتواصل فقط)
};
const REMOTE = !!(CONFIG.SUPABASE_URL && CONFIG.SUPABASE_KEY);

const WILAYAS = ["أدرار","الشلف","الأغواط","أم البواقي","باتنة","بجاية","بسكرة","بشار","البليدة","البويرة","تمنراست","تبسة","تلمسان","تيارت","تيزي وزو","الجزائر","الجلفة","جيجل","سطيف","سعيدة","سكيكدة","سيدي بلعباس","عنابة","قالمة","قسنطينة","المدية","مستغانم","المسيلة","معسكر","ورقلة","وهران","البيض","إيليزي","برج بوعريريج","بومرداس","الطارف","تندوف","تيسمسيلت","الوادي","خنشلة","سوق أهراس","تيبازة","ميلة","عين الدفلى","النعامة","عين تموشنت","غرداية","غليزان","تيميمون","برج باجي مختار","أولاد جلال","بني عباس","عين صالح","عين قزام","توقرت","جانت","المغير","المنيعة","أفلو","بريكة","القصر الشلالة","مسعد","عين وسارة","بوسعادة","البيض سيدي الشيخ","القنطرة","بئر العاتر","قصر البخاري","العريشة"];

const DEFAULT_PRODUCTS = [
  { id: "p1", name: "Casio MTP-1302D", price: 2800, stock: 10, img: "images/casio.jpg", active: true },
  { id: "p2", name: "Tissot Gentleman", price: 12500, stock: 5, img: "images/tissot.jpg", active: true },
  { id: "p3", name: "Seiko 5 Sports", price: 11000, stock: 5, img: "images/seiko.jpg", active: true },
  { id: "p4", name: "Daniel Wellington", price: 6500, stock: 8, img: "images/dw.jpg", active: true }
];
const DEFAULT_DELIVERY = { home: 800, office: 500 };

const LS = {
  get: (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? d; } catch { return d; } },
  set: (k, v) => localStorage.setItem(k, JSON.stringify(v))
};
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const money = v => Number(v).toLocaleString("en-US") + " DA";
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

async function rest(path, { method = "GET", body, token, prefer } = {}) {
  const r = await fetch(CONFIG.SUPABASE_URL + "/rest/v1/" + path, {
    method,
    headers: { apikey: CONFIG.SUPABASE_KEY, Authorization: "Bearer " + (token || CONFIG.SUPABASE_KEY), "Content-Type": "application/json", ...(prefer ? { Prefer: prefer } : {}) },
    body: body ? JSON.stringify(body) : undefined
  });
  const t = await r.text();
  if (!r.ok) { let m = t; try { m = JSON.parse(t).message || t; } catch {} throw new Error(m); }
  return t ? JSON.parse(t) : null;
}

/* ===== واجهة المتجر ===== */
const API = {
  async products() {
    if (REMOTE) return rest("products?select=*&active=eq.true&order=created_at");
    return LS.get("fw_products", DEFAULT_PRODUCTS).filter(p => p.active);
  },
  async delivery() {
    if (REMOTE) { const r = await rest("settings?key=eq.delivery&select=value"); return r[0]?.value || DEFAULT_DELIVERY; }
    return LS.get("fw_delivery", DEFAULT_DELIVERY);
  },
  // o = {name,phone,wilaya,commune,address,delivery,items:[{id,qty}]}
  async placeOrder(o) {
    if (REMOTE) return rest("rpc/place_order", { method: "POST", body: { p: o } });
    const prods = LS.get("fw_products", DEFAULT_PRODUCTS), dl = await this.delivery();
    const items = []; let sub = 0;
    for (const it of o.items) {
      const p = prods.find(x => x.id === it.id), q = Math.min(10, Math.max(1, it.qty));
      if (!p || !p.active || p.stock < q) throw new Error("المخزون غير كاف: " + (p ? p.name : "؟"));
      items.push({ id: p.id, name: p.name, price: p.price, qty: q }); sub += p.price * q;
    }
    items.forEach(i => { prods.find(x => x.id === i.id).stock -= i.qty; });
    LS.set("fw_products", prods);
    const fee = o.delivery === "office" ? dl.office : dl.home, orders = LS.get("fw_orders", []);
    const num = (orders[0]?.num || 0) + 1;
    orders.unshift({ id: uid(), num, created_at: new Date().toISOString(), name: o.name, phone: o.phone, wilaya: o.wilaya, commune: o.commune, address: o.address, delivery: o.delivery, items, subtotal: sub, fee, total: sub + fee, status: "new" });
    LS.set("fw_orders", orders);
    return { num, total: sub + fee };
  }
};

/* ===== واجهة الإدارة ===== */
const ADMIN = {
  async login(email, pw) {
    if (!REMOTE) { if (pw !== "admin") throw new Error("وضع تجريبي: كلمة السر هي admin"); return "local"; }
    const r = await fetch(CONFIG.SUPABASE_URL + "/auth/v1/token?grant_type=password", { method: "POST", headers: { apikey: CONFIG.SUPABASE_KEY, "Content-Type": "application/json" }, body: JSON.stringify({ email, password: pw }) });
    const j = await r.json();
    if (!r.ok) throw new Error("البريد أو كلمة السر غير صحيحة");
    return j.access_token;
  },
  orders: t => REMOTE ? rest("orders?select=*&order=created_at.desc", { token: t }) : Promise.resolve(LS.get("fw_orders", [])),
  async setStatus(t, id, status) {
    if (REMOTE) return rest("orders?id=eq." + id, { method: "PATCH", body: { status }, token: t });
    LS.set("fw_orders", LS.get("fw_orders", []).map(o => o.id === id ? { ...o, status } : o));
  },
  products: t => REMOTE ? rest("products?select=*&order=created_at", { token: t }) : Promise.resolve(LS.get("fw_products", DEFAULT_PRODUCTS)),
  async saveProduct(t, p) {
    if (REMOTE) return p.id ? rest("products?id=eq." + p.id, { method: "PATCH", body: p, token: t }) : rest("products", { method: "POST", body: p, token: t });
    const l = LS.get("fw_products", DEFAULT_PRODUCTS);
    if (p.id) LS.set("fw_products", l.map(x => x.id === p.id ? { ...x, ...p } : x)); else LS.set("fw_products", [...l, { ...p, id: uid() }]);
  },
  async delProduct(t, id) {
    if (REMOTE) return rest("products?id=eq." + id, { method: "DELETE", token: t });
    LS.set("fw_products", LS.get("fw_products", DEFAULT_PRODUCTS).filter(x => x.id !== id));
  },
  async saveDelivery(t, v) {
    if (REMOTE) return rest("settings", { method: "POST", body: { key: "delivery", value: v }, token: t, prefer: "resolution=merge-duplicates" });
    LS.set("fw_delivery", v);
  }
};
