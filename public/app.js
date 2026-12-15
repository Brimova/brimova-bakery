const WHATSAPP = "2349059213464";
let products = [], cart = JSON.parse(localStorage.getItem("brimova-cart") || "[]"), activeCategory = "All";
const $ = s => document.querySelector(s);
const format = n => "₦" + Number(n).toLocaleString("en-NG");
const save = () => { localStorage.setItem("brimova-cart", JSON.stringify(cart)); renderCart(); };
const toast = message => { const el=$("#toast"); el.textContent=message; el.classList.add("show"); setTimeout(()=>el.classList.remove("show"),2500); };

async function loadProducts(){
  try { const r=await fetch("/api/products"); products=await r.json(); renderProducts(); }
  catch { $("#productGrid").innerHTML='<p class="loading">The menu could not load. Please refresh the page.</p>'; }
}
function renderProducts(){
  const visible=activeCategory==="All"?products:products.filter(p=>p.category===activeCategory);
  $("#productGrid").innerHTML=visible.map(p=>`<article class="product-card">
    <div class="product-visual"><span class="product-tag">${p.tag}</span><span class="product-emoji">${p.emoji}</span></div>
    <div class="product-info"><h3>${p.name}</h3><p>${p.description}</p><div class="product-buy"><span class="product-price">${format(p.price)}</span><button class="add-button" data-add="${p.id}" aria-label="Add ${p.name} to bag">+</button></div></div>
  </article>`).join("");
  document.querySelectorAll("[data-add]").forEach(b=>b.addEventListener("click",()=>addToCart(b.dataset.add)));
}
function addToCart(id){const item=cart.find(x=>x.id===id);if(item)item.quantity++;else cart.push({id,quantity:1});save();toast("Added to your bag.");}
function total(){return cart.reduce((sum,item)=>{const p=products.find(x=>x.id===item.id);return sum+(p?p.price*item.quantity:0)},0);}
function renderCart(){
  $("#cartCount").textContent=cart.reduce((s,i)=>s+i.quantity,0);
  $("#subtotal").textContent=format(total());$("#checkoutTotal").textContent=format(total());
  if(!cart.length){$("#cartItems").innerHTML='<div class="empty-cart">Your bag is waiting for something sweet.</div>';return;}
  $("#cartItems").innerHTML=cart.map(item=>{const p=products.find(x=>x.id===item.id);if(!p)return "";return `<div class="cart-row"><div class="cart-thumb">${p.emoji}</div><div><h4>${p.name}</h4><small>${format(p.price)} each</small><div class="qty-controls"><button data-dec="${p.id}">−</button><span>${item.quantity}</span><button data-inc="${p.id}">+</button></div></div><strong>${format(p.price*item.quantity)}</strong></div>`}).join("");
  document.querySelectorAll("[data-inc]").forEach(b=>b.onclick=()=>{cart.find(x=>x.id===b.dataset.inc).quantity++;save();});
  document.querySelectorAll("[data-dec]").forEach(b=>b.onclick=()=>{const i=cart.find(x=>x.id===b.dataset.dec);i.quantity--;if(i.quantity<=0)cart=cart.filter(x=>x.id!==b.dataset.dec);save();});
}
function showCart(){ $("#cartDrawer").classList.add("open");$("#overlay").classList.add("show");}
function hidePanels(){ $("#cartDrawer").classList.remove("open");$("#checkoutModal").classList.remove("show");$("#overlay").classList.remove("show");}
$("#openCart").onclick=showCart;$("#closeCart").onclick=hidePanels;$("#overlay").onclick=hidePanels;$("#closeCheckout").onclick=hidePanels;
$("#filters").addEventListener("click",e=>{const b=e.target.closest("[data-category]");if(!b)return;activeCategory=b.dataset.category;document.querySelectorAll(".filter").forEach(x=>x.classList.toggle("active",x===b));renderProducts();});
$("#checkoutBtn").onclick=()=>{if(!cart.length){toast("Your bag is empty.");return;}$("#checkoutTotal").textContent=format(total());$("#cartDrawer").classList.remove("open");$("#checkoutModal").classList.add("show");$("#overlay").classList.add("show");};
$("#fulfilment").onchange=e=>{$("#addressField").style.display=e.target.value==="Delivery"?"block":"none";};
$("#checkoutForm").onsubmit=async e=>{
  e.preventDefault();const form=new FormData(e.target);const customer={name:form.get("name").trim(),email:form.get("email").trim(),phone:form.get("phone").trim()};
  const fulfilment=form.get("fulfilment"),address=form.get("address").trim(),notes=form.get("notes").trim();
  if(fulfilment==="Delivery"&&!address){$("#formError").textContent="Please enter your delivery address.";return;}
  const btn=$("#payBtn");btn.disabled=true;btn.textContent="Connecting to Paystack…";$("#formError").textContent="";
  try{
    const response=await fetch("/api/paystack/initialize",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({items:cart,customer,fulfilment,address,notes})});
    const data=await response.json();if(!response.ok)throw new Error(data.error||"Unable to start payment.");
    window.location.href=data.authorization_url;
  }catch(err){$("#formError").textContent=err.message;btn.disabled=false;btn.textContent="Pay securely with Paystack ↗";}
};
$("#year").textContent=new Date().getFullYear();
loadProducts().then(()=>{renderCart();const params=new URLSearchParams(location.search);if(params.get("payment")==="success"){cart=[];save();const order=params.get("order");toast("Payment confirmed. Order "+order+" received.");history.replaceState({}, "", "/");}else if(params.get("payment")==="failed")toast("Payment was not completed. You can try again.");else if(params.get("payment")==="unverified")toast("We could not verify payment. Please contact the bakery.");});
