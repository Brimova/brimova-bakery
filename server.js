const express = require("express");
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");
require("dotenv").config();

const app = express();
const PORT = process.env.PORT || 3000;
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, "data");
const ORDERS_FILE = path.join(DATA_DIR, "orders.json");
fs.mkdirSync(DATA_DIR, { recursive: true });
if (!fs.existsSync(ORDERS_FILE)) fs.writeFileSync(ORDERS_FILE, "[]");

app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

const products = [
  { id:"classic-cake", name:"Classic Celebration Cake", category:"Cakes", price:28000, description:"Soft vanilla sponge with smooth buttercream.", emoji:"🎂", tag:"Bestseller" },
  { id:"chocolate-cake", name:"Chocolate Fudge Cake", category:"Cakes", price:35000, description:"Rich chocolate layers with silky fudge frosting.", emoji:"🍫", tag:"Rich & indulgent" },
  { id:"cupcakes", name:"Vanilla Cupcake Box", category:"Pastries", price:12000, description:"A box of six fluffy, beautifully frosted cupcakes.", emoji:"🧁", tag:"Box of 6" },
  { id:"meat-pie", name:"Golden Meat Pies", category:"Pastries", price:8000, description:"Flaky pastry filled with a savoury, well-seasoned filling.", emoji:"🥟", tag:"Box of 4" },
  { id:"cookies", name:"Choc-Chip Cookies", category:"Cookies", price:6500, description:"Buttery cookies loaded with chocolate chips.", emoji:"🍪", tag:"Box of 6" },
  { id:"sourdough", name:"Fresh Sandwich Loaf", category:"Bread", price:4500, description:"A soft, freshly baked loaf for everyday moments.", emoji:"🍞", tag:"Fresh daily" }
];

function readOrders() {
  try { return JSON.parse(fs.readFileSync(ORDERS_FILE, "utf8")); } catch { return []; }
}
function writeOrders(orders) {
  fs.writeFileSync(ORDERS_FILE, JSON.stringify(orders, null, 2));
}
function money(n) { return `₦${Number(n).toLocaleString("en-NG")}`; }

app.get("/api/products", (_req, res) => res.json(products));

app.post("/api/paystack/initialize", async (req, res) => {
  try {
    if (!process.env.PAYSTACK_SECRET_KEY) return res.status(503).json({ error:"Online payment is not configured yet. Please contact the bakery to complete your order." });
    const { items, customer, fulfilment, address, notes } = req.body || {};
    if (!Array.isArray(items) || !items.length || !customer?.name || !customer?.email || !customer?.phone) {
      return res.status(400).json({ error:"Please provide your cart and complete contact details." });
    }
    if (!["Delivery", "Pickup"].includes(fulfilment)) return res.status(400).json({ error:"Choose delivery or pickup." });
    if (fulfilment === "Delivery" && !address?.trim()) return res.status(400).json({ error:"Enter your delivery address." });

    const normalized = [];
    for (const item of items) {
      const product = products.find(p => p.id === item.id);
      const qty = Math.max(1, Math.min(50, parseInt(item.quantity, 10) || 1));
      if (!product) return res.status(400).json({ error:"An item in your cart is unavailable." });
      normalized.push({ id:product.id, name:product.name, price:product.price, quantity:qty });
    }
    const total = normalized.reduce((sum, p) => sum + p.price * p.quantity, 0);
    const orderId = `BR-${Date.now()}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
    const order = {
      id:orderId, items:normalized, total, customer, fulfilment,
      address:fulfilment === "Delivery" ? address.trim() : "",
      notes:notes || "", status:"pending_payment", createdAt:new Date().toISOString()
    };
    const orders = readOrders(); orders.unshift(order); writeOrders(orders);

    const response = await fetch("https://api.paystack.co/transaction/initialize", {
      method:"POST",
      headers:{ Authorization:`Bearer ${process.env.PAYSTACK_SECRET_KEY}`, "Content-Type":"application/json" },
      body:JSON.stringify({
        email:customer.email,
        amount:total * 100,
        currency:"NGN",
        reference:orderId,
        callback_url:`${process.env.SITE_URL || `http://localhost:${PORT}`}/payment-callback`,
        metadata:{ order_id:orderId, customer_name:customer.name, phone:customer.phone }
      })
    });
    const result = await response.json();
    if (!response.ok || !result.status) throw new Error(result.message || "Could not initialize payment.");
    order.paystackAccessCode = result.data.access_code;
    writeOrders(orders);
    res.json({ authorization_url:result.data.authorization_url });
  } catch (err) {
    res.status(500).json({ error:err.message || "Payment could not be started." });
  }
});

app.get("/payment-callback", async (req, res) => {
  const reference = String(req.query.reference || "");
  if (!reference || !process.env.PAYSTACK_SECRET_KEY) return res.redirect("/?payment=unverified");
  try {
    const response = await fetch(`https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`, {
      headers:{ Authorization:`Bearer ${process.env.PAYSTACK_SECRET_KEY}` }
    });
    const result = await response.json();
    const orders = readOrders();
    const order = orders.find(o => o.id === reference);
    if (result.status && result.data?.status === "success" && order && result.data.amount === order.total * 100) {
      order.status = "paid";
      order.paidAt = new Date().toISOString();
      order.paystackReference = reference;
      writeOrders(orders);
      return res.redirect(`/?payment=success&order=${encodeURIComponent(reference)}`);
    }
    if (order) { order.status = "payment_not_confirmed"; writeOrders(orders); }
    return res.redirect("/?payment=failed");
  } catch {
    return res.redirect("/?payment=unverified");
  }
});

app.get("/api/admin/orders", (req, res) => {
  const token = req.headers.authorization || "";
  if (!process.env.ADMIN_PASSWORD || token !== `Bearer ${process.env.ADMIN_PASSWORD}`) return res.status(401).json({ error:"Unauthorized" });
  res.json(readOrders());
});

app.post("/api/paystack/webhook", express.raw({ type:"application/json" }), (req, res) => {
  const signature = req.headers["x-paystack-signature"];
  const expected = crypto.createHmac("sha512", process.env.PAYSTACK_SECRET_KEY || "").update(req.body).digest("hex");
  if (!signature || signature !== expected) return res.sendStatus(401);
  const event = JSON.parse(req.body.toString());
  if (event.event === "charge.success") {
    const reference = event.data?.reference;
    const orders = readOrders();
    const order = orders.find(o => o.id === reference);
    if (order && event.data.amount === order.total * 100) {
      order.status = "paid"; order.paidAt = new Date().toISOString(); order.paystackReference = reference;
      writeOrders(orders);
    }
  }
  res.sendStatus(200);
});

app.get("*", (_req, res) => res.sendFile(path.join(__dirname, "public", "index.html")));
app.listen(PORT, () => console.log(`BRIMOVA Bakery running on port ${PORT}`));
