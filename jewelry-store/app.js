/* Maison Aurelle storefront interactions. State persists in localStorage. */
(() => {
  const $ = (s, el = document) => el.querySelector(s);
  const money = (n) => "$" + n.toLocaleString("en-US");
  const store = {
    get: (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
    set: (k, v) => localStorage.setItem(k, JSON.stringify(v)),
  };

  let cart = store.get("aurelle-cart", []);
  let wish = new Set(store.get("aurelle-wish", []));
  let filter = "all";
  let query = "";
  let sort = "featured";
  let showWishOnly = false;

  /* ---------- hero & story art ---------- */
  $("#heroPiece").innerHTML = renderPiece(PRODUCTS[0]);
  $("#storyPiece").innerHTML = renderPiece({ type: "necklace", style: "pearl", metal: "gold", gem: "pearl" });

  /* ---------- categories ---------- */
  $("#cats").innerHTML = CATEGORIES.map((c) => {
    const count = PRODUCTS.filter((p) => p.cat === c.id).length;
    return `<button class="cat" data-cat="${c.id}">
      <div class="cat__art">${renderPiece(c.sample)}</div>
      <div class="cat__meta"><h3>${c.name}</h3><p>${c.blurb}</p><span>${count} pieces →</span></div>
    </button>`;
  }).join("");
  $("#cats").addEventListener("click", (e) => {
    const b = e.target.closest(".cat");
    if (!b) return;
    setFilter(b.dataset.cat);
    $("#shop").scrollIntoView({ behavior: "smooth" });
  });

  /* ---------- filters ---------- */
  const filterDefs = [{ id: "all", name: "All" }, ...CATEGORIES];
  function renderFilters() {
    $("#filters").innerHTML = filterDefs
      .map((f) => `<button class="chip ${f.id === filter && !showWishOnly ? "is-active" : ""}" data-f="${f.id}">${f.name}</button>`)
      .join("") + `<button class="chip ${showWishOnly ? "is-active" : ""}" data-f="wish">♡ Wishlist</button>`;
  }
  function setFilter(f) {
    if (f === "wish") { showWishOnly = true; filter = "all"; }
    else { showWishOnly = false; filter = f; }
    renderFilters();
    renderGrid();
  }
  $("#filters").addEventListener("click", (e) => {
    const b = e.target.closest(".chip");
    if (b) setFilter(b.dataset.f);
  });
  $("#search").addEventListener("input", (e) => { query = e.target.value.trim().toLowerCase(); renderGrid(); });
  $("#sort").addEventListener("change", (e) => { sort = e.target.value; renderGrid(); });

  /* ---------- product grid ---------- */
  const heart = `<svg viewBox="0 0 24 24"><path d="M12 20.5s-7.5-4.6-9.2-9.4C1.6 7.6 3.8 4.5 7.1 4.5c2 0 3.6 1.1 4.9 2.9 1.3-1.8 2.9-2.9 4.9-2.9 3.3 0 5.5 3.1 4.3 6.6-1.7 4.8-9.2 9.4-9.2 9.4z"/></svg>`;
  const artCache = new Map();
  const artFor = (p) => {
    const key = `${p.id}-${p.metal}`;
    if (!artCache.has(key)) artCache.set(key, renderPiece(p));
    return artCache.get(key);
  };

  function visibleProducts() {
    let list = PRODUCTS.filter((p) =>
      (filter === "all" || p.cat === filter) &&
      (!showWishOnly || wish.has(p.id)) &&
      (!query || (p.name + " " + p.cat + " " + (p.gem || "") + " " + METALS[p.metal].name).toLowerCase().includes(query))
    );
    if (sort === "price-asc") list = [...list].sort((a, b) => a.price - b.price);
    if (sort === "price-desc") list = [...list].sort((a, b) => b.price - a.price);
    if (sort === "name") list = [...list].sort((a, b) => a.name.localeCompare(b.name));
    return list;
  }

  function renderGrid() {
    const list = visibleProducts();
    $("#empty").hidden = list.length > 0;
    $("#empty").textContent = showWishOnly && !wish.size ? "Your wishlist is empty — tap ♡ on any piece to save it." : "No pieces match your search.";
    $("#grid").innerHTML = list.map((p, i) => `
      <article class="card" style="--i:${i}" data-id="${p.id}">
        <div class="card__art">
          ${p.tag ? `<span class="card__tag">${p.tag}</span>` : ""}
          <button class="card__wish ${wish.has(p.id) ? "is-on" : ""}" data-wish="${p.id}" aria-label="Save ${p.name}">${heart}</button>
          ${artFor(p)}
          <button class="card__quick" data-view="${p.id}">Quick view</button>
        </div>
        <div class="card__info">
          <div><h3>${p.name}</h3><p>${METALS[p.metal].name}${p.gem ? " · " + GEMS[p.gem].name : ""}</p></div>
          <strong>${money(p.price)}</strong>
        </div>
        <button class="card__add" data-add="${p.id}">Add to bag</button>
      </article>`).join("");
  }

  $("#grid").addEventListener("click", (e) => {
    const w = e.target.closest("[data-wish]");
    if (w) return toggleWish(+w.dataset.wish);
    const a = e.target.closest("[data-add]");
    if (a) return addToCart(+a.dataset.add);
    const card = e.target.closest(".card");
    if (card) openModal(+card.dataset.id);
  });

  /* ---------- wishlist ---------- */
  function toggleWish(id) {
    wish.has(id) ? wish.delete(id) : wish.add(id);
    store.set("aurelle-wish", [...wish]);
    updateBadges();
    renderGrid();
    if (currentId === id) $("#mWish").classList.toggle("is-on", wish.has(id));
    toast(wish.has(id) ? "Saved to your wishlist ♡" : "Removed from wishlist");
  }
  $("#wishBtn").addEventListener("click", () => { setFilter("wish"); $("#shop").scrollIntoView({ behavior: "smooth" }); });

  /* ---------- modal ---------- */
  let currentId = null;
  let chosen = { metal: null, size: null };
  const SIZES = { ring: ["5", "6", "7", "8", "9"], bracelet: ["S", "M", "L"] };

  function openModal(id) {
    const p = PRODUCTS.find((x) => x.id === id);
    currentId = id;
    chosen = { metal: p.metal, size: null };
    $("#mCat").textContent = CATEGORIES.find((c) => c.id === p.cat).name;
    $("#mTitle").textContent = p.name;
    $("#mPrice").textContent = money(p.price);
    $("#mDesc").textContent = p.desc;
    $("#mWish").classList.toggle("is-on", wish.has(id));
    drawModalArt(p);
    $("#mMetals").innerHTML = Object.entries(METALS).map(([k, m]) =>
      `<button class="swatch ${k === p.metal ? "is-active" : ""}" data-metal="${k}" title="${m.name}" style="--a:${m.stops[1]};--b:${m.stops[2]}"><span>${m.name}</span></button>`).join("");
    const sizes = SIZES[p.type];
    $("#mSizeWrap").hidden = !sizes;
    $("#mSizes").innerHTML = (sizes || []).map((s) => `<button class="size" data-size="${s}">${s}</button>`).join("");
    $("#modal").hidden = false;
    requestAnimationFrame(() => $("#modal").classList.add("is-open"));
    document.body.style.overflow = "hidden";
  }
  function drawModalArt(p) { $("#mArt").innerHTML = renderPiece({ ...p, metal: chosen.metal }); }
  function closeModal() {
    $("#modal").classList.remove("is-open");
    setTimeout(() => { $("#modal").hidden = true; }, 300);
    document.body.style.overflow = "";
    currentId = null;
  }
  $("#modal").addEventListener("click", (e) => {
    if (e.target.closest("[data-close]")) return closeModal();
    const sw = e.target.closest("[data-metal]");
    if (sw) {
      chosen.metal = sw.dataset.metal;
      document.querySelectorAll(".swatch").forEach((s) => s.classList.toggle("is-active", s === sw));
      drawModalArt(PRODUCTS.find((x) => x.id === currentId));
    }
    const sz = e.target.closest("[data-size]");
    if (sz) {
      chosen.size = sz.dataset.size;
      document.querySelectorAll(".size").forEach((s) => s.classList.toggle("is-active", s === sz));
    }
  });
  $("#mWish").addEventListener("click", () => toggleWish(currentId));
  $("#mAdd").addEventListener("click", () => {
    const p = PRODUCTS.find((x) => x.id === currentId);
    if (SIZES[p.type] && !chosen.size) {
      $("#mSizes").classList.remove("shake"); void $("#mSizes").offsetWidth; $("#mSizes").classList.add("shake");
      return toast("Please choose a size");
    }
    addToCart(currentId, chosen.metal, chosen.size);
    closeModal();
    setTimeout(openDrawer, 250);
  });

  /* ---------- cart ---------- */
  function addToCart(id, metal, size) {
    const p = PRODUCTS.find((x) => x.id === id);
    metal = metal || p.metal;
    size = size || (SIZES[p.type] ? SIZES[p.type][Math.floor(SIZES[p.type].length / 2)] : null);
    const key = `${id}|${metal}|${size || ""}`;
    const line = cart.find((l) => l.key === key);
    line ? line.qty++ : cart.push({ key, id, metal, size, qty: 1 });
    saveCart();
    toast(`${p.name} added to your bag`);
    const btn = $("#cartBtn");
    btn.classList.remove("bump"); void btn.offsetWidth; btn.classList.add("bump");
  }
  function saveCart() { store.set("aurelle-cart", cart); updateBadges(); renderDrawer(); }

  function renderDrawer() {
    const count = cart.reduce((s, l) => s + l.qty, 0);
    $("#drawerTitle").textContent = `Your bag (${count})`;
    $("#drawerFoot").hidden = !cart.length;
    if (!cart.length) {
      $("#drawerBody").innerHTML = `<div class="drawer__empty"><p>Your bag is empty.</p><a href="#shop" class="btn btn--dark" data-close-drawer>Discover the collection</a></div>`;
      return;
    }
    $("#drawerBody").innerHTML = cart.map((l) => {
      const p = PRODUCTS.find((x) => x.id === l.id);
      return `<div class="line">
        <div class="line__art">${renderPiece({ ...p, metal: l.metal })}</div>
        <div class="line__info">
          <h4>${p.name}</h4>
          <p>${METALS[l.metal].name}${l.size ? " · Size " + l.size : ""}</p>
          <div class="qty">
            <button data-dec="${l.key}" aria-label="Decrease">−</button><span>${l.qty}</span><button data-inc="${l.key}" aria-label="Increase">+</button>
          </div>
        </div>
        <div class="line__right"><strong>${money(p.price * l.qty)}</strong><button class="line__rm" data-rm="${l.key}">Remove</button></div>
      </div>`;
    }).join("");
    $("#subtotal").textContent = money(cart.reduce((s, l) => s + PRODUCTS.find((x) => x.id === l.id).price * l.qty, 0));
  }
  $("#drawerBody").addEventListener("click", (e) => {
    const t = e.target;
    const find = (k) => cart.find((l) => l.key === k);
    if (t.dataset.inc) { find(t.dataset.inc).qty++; saveCart(); }
    if (t.dataset.dec) { const l = find(t.dataset.dec); l.qty--; if (!l.qty) cart = cart.filter((x) => x !== l); saveCart(); }
    if (t.dataset.rm) { cart = cart.filter((x) => x.key !== t.dataset.rm); saveCart(); }
  });

  function openDrawer() { $("#drawer").classList.add("is-open"); $("#drawer").setAttribute("aria-hidden", "false"); document.body.style.overflow = "hidden"; }
  function closeDrawer() { $("#drawer").classList.remove("is-open"); $("#drawer").setAttribute("aria-hidden", "true"); document.body.style.overflow = ""; }
  $("#cartBtn").addEventListener("click", openDrawer);
  $("#drawer").addEventListener("click", (e) => { if (e.target.closest("[data-close-drawer]")) closeDrawer(); });
  $("#checkoutBtn").addEventListener("click", () => {
    cart = []; saveCart(); closeDrawer();
    toast("Thank you! This is a demo store — no payment was taken ✦");
  });

  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    if (!$("#modal").hidden) closeModal();
    closeDrawer();
  });

  /* ---------- misc ---------- */
  function updateBadges() {
    const c = cart.reduce((s, l) => s + l.qty, 0);
    $("#cartCount").textContent = c; $("#cartCount").classList.toggle("is-on", c > 0);
    $("#wishCount").textContent = wish.size; $("#wishCount").classList.toggle("is-on", wish.size > 0);
  }
  let toastT;
  function toast(msg) {
    const t = $("#toast");
    t.textContent = msg; t.classList.add("is-on");
    clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove("is-on"), 2400);
  }

  $("#newsForm").addEventListener("submit", (e) => {
    e.preventDefault(); e.target.hidden = true; $("#newsOk").hidden = false;
  });

  $("#menuBtn").addEventListener("click", () => document.body.classList.toggle("menu-open"));
  $("#navLinks").addEventListener("click", (e) => { if (e.target.tagName === "A") document.body.classList.remove("menu-open"); });

  window.addEventListener("scroll", () => $("#nav").classList.toggle("is-scrolled", scrollY > 40), { passive: true });

  const io = new IntersectionObserver((entries) => entries.forEach((en) => {
    if (en.isIntersecting) { en.target.classList.add("is-in"); io.unobserve(en.target); }
  }), { threshold: 0.12 });
  document.querySelectorAll(".reveal, .section__head, .cat, .story__text, .story__art, blockquote, .newsletter").forEach((el) => {
    el.classList.add("reveal"); io.observe(el);
  });

  renderFilters();
  renderGrid();
  renderDrawer();
  updateBadges();
})();
