/**
 * ZAYLO — Interactive Storefront Engine
 * Driven by window.STORE_DATA (js/data.js)
 */
(function () {
  "use strict";

  const DATA = window.STORE_DATA;
  if (!DATA) return;

  const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
  const easeInOut = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
  const inrFormatter = new Intl.NumberFormat("en-IN");
  const formatPrice = (amount) => `${DATA.brand.currency}${inrFormatter.format(amount)}`;

  // Shared Capsule State: key = `${garmentId}::${size}`
  const capsuleState = new Map();
  const wishlistState = new Set();
  let toastTimer = null;

  function showToast(msg) {
    const toast = document.getElementById("mobileToast");
    if (!toast) return;
    toast.textContent = msg;
    toast.removeAttribute("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toast.setAttribute("hidden", "");
    }, 2000);
  }

  function renderWishlist() {
    const saved = DATA.signatureGarments.filter((g) => wishlistState.has(g.id));
    const count = saved.length;
    const headerCount = document.getElementById("headerWishlistCount");
    const mobileCount = document.getElementById("mobileWishlistCount");
    const list = document.getElementById("wishlistSheetList");
    const label = document.getElementById("wishlistSheetCount");
    [headerCount, mobileCount].forEach((el) => {
      if (!el) return;
      el.textContent = String(count);
      el.toggleAttribute("hidden", count === 0);
    });
    if (!list || !label) return;
    label.textContent = count ? `${count} ${count === 1 ? "piece" : "pieces"} saved` : "Nothing saved yet";
    list.innerHTML = count ? "" : '<div class="sheet-bag-empty">Save pieces as you explore them. They will stay separate from your fitting bag.</div>';
    saved.forEach((g) => {
      const item = document.createElement("div");
      item.className = "sheet-bag-item";
      item.innerHTML = `<img src="${g.image}" alt="${g.name}" /><div><strong>${g.name}</strong><span>${g.color} · ${formatPrice(g.price)}</span></div><button type="button" class="picker-wishlist-btn" aria-label="Remove ${g.name} from wishlist"><i class="ph ph-heart-break" aria-hidden="true"></i></button>`;
      item.querySelector("button").addEventListener("click", () => {
        wishlistState.delete(g.id);
        renderWishlist();
      });
      item.querySelector("img").addEventListener("click", () => openProductSheet(g));
      list.appendChild(item);
    });
  }

  function toggleWishlist(garment) {
    if (wishlistState.has(garment.id)) {
      wishlistState.delete(garment.id);
      showToast(`${garment.name} removed from saved pieces`);
    } else {
      wishlistState.add(garment.id);
      showToast(`${garment.name} saved for later`);
    }
    renderWishlist();
  }

  /* ========================================================================
     0. MOBILE DRAWER & LIVE OPENING HOURS
     ======================================================================== */
  function initHeader() {
    const pill = document.getElementById("hoursPill");
    const text = document.getElementById("hoursText");
    const now = new Date();
    const dayInfo = DATA.hours[now.getDay()];

    if (!dayInfo) {
      pill.classList.add("is-closed");
      text.textContent = "Closed today · Opens Tue 10:30";
    } else {
      const [oh, om] = dayInfo.open.split(":").map(Number);
      const [ch, cm] = dayInfo.close.split(":").map(Number);
      const mins = now.getHours() * 60 + now.getMinutes();
      const openMins = oh * 60 + om;
      const closeMins = ch * 60 + cm;
      if (mins >= openMins && mins < closeMins) {
        text.textContent = `Open now · until ${dayInfo.close}`;
      } else {
        pill.classList.add("is-closed");
        text.textContent = mins < openMins ? `Opens today at ${dayInfo.open}` : `Closed · ${dayInfo.label}`;
      }
    }

    const menuBtn = document.getElementById("mobileMenuBtn");
    const drawer = document.getElementById("mobileDrawer");
    menuBtn.addEventListener("click", () => {
      const open = !drawer.hasAttribute("hidden");
      if (open) {
        drawer.setAttribute("hidden", "");
        menuBtn.setAttribute("aria-expanded", "false");
      } else {
        drawer.removeAttribute("hidden");
        menuBtn.setAttribute("aria-expanded", "true");
      }
    });
    drawer.querySelectorAll("a").forEach((a) => {
      a.addEventListener("click", () => {
        drawer.setAttribute("hidden", "");
        menuBtn.setAttribute("aria-expanded", "false");
      });
    });

    // Mobile Quick Search Bar
    const searchBtn = document.getElementById("mobileSearchBtn");
    const searchBar = document.getElementById("mobileSearchBar");
    const searchInput = document.getElementById("mobileGlobalSearch");
    const searchClose = document.getElementById("mobileSearchClose");
    const catalogSearch = document.getElementById("catalogSearchInput");

    if (searchBtn && searchBar && searchInput) {
      searchBtn.addEventListener("click", () => {
        const isHidden = searchBar.hasAttribute("hidden");
        if (isHidden) {
          searchBar.removeAttribute("hidden");
          searchInput.focus();
        } else {
          searchBar.setAttribute("hidden", "");
        }
      });
      searchClose?.addEventListener("click", () => {
        searchBar.setAttribute("hidden", "");
      });
      searchInput.addEventListener("input", () => {
        if (catalogSearch) {
          catalogSearch.value = searchInput.value;
          catalogSearch.dispatchEvent(new Event("input"));
        }
      });
      searchInput.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          searchBar.setAttribute("hidden", "");
          document.getElementById("capsule")?.scrollIntoView({ behavior: "smooth" });
        }
      });
    }
  }

  /* ========================================================================
     1. HERO ROTATING GARMENT TURNTABLE
     ======================================================================== */
  function initTurntable() {
    const garments = DATA.signatureGarments;
    const count = garments.length;
    const stepDeg = 360 / count;

    const ring = document.getElementById("turntableRing");
    const disc = document.getElementById("linenDisc");
    const titleEl = document.getElementById("heroTitle");
    const descEl = document.getElementById("heroDesc");
    const priceEl = document.getElementById("heroPrice");
    const colorEl = document.getElementById("heroColor");
    const catEl = document.getElementById("heroCategory");
    const weightEl = document.getElementById("heroWeight");
    const indexEl = document.getElementById("turntableIndex");

    let currentIdx = 0;
    let currentRot = 0;
    let ringRadius = 215;

    const plates = garments.map((g, i) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "garment-plate";
      btn.setAttribute("aria-label", `Select ${g.name}`);
      btn.innerHTML = `<img src="${g.image}" alt="${g.name}" />`;
      btn.addEventListener("click", () => goTo(i));
      ring.appendChild(btn);
      return btn;
    });

    function layoutPlates() {
      const discW = disc.clientWidth || 560;
      ringRadius = discW * 0.36;
      const plateSize = Math.round(discW * 0.24);
      plates.forEach((btn, i) => {
        btn.style.width = `${plateSize}px`;
        btn.style.height = `${plateSize}px`;
        btn.style.margin = `${-plateSize / 2}px 0 0 ${-plateSize / 2}px`;
        btn.dataset.baseAngle = String(i * stepDeg);
      });
      applyRotation(currentRot);
    }

    function applyRotation(deg) {
      ring.style.transform = `rotate(${deg}deg)`;
      plates.forEach((btn, i) => {
        // Place at angle i*stepDeg (with 0 at bottom/front = +90deg in standard polar, or left-facing = 180deg)
        const angleRad = ((i * stepDeg + 180) * Math.PI) / 180;
        const x = Math.cos(angleRad) * ringRadius;
        const y = Math.sin(angleRad) * ringRadius;
        btn.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) rotate(${-deg}deg)`;
        btn.classList.toggle("is-active", i === currentIdx);
      });
    }

    function updateInfo(g) {
      catEl.textContent = g.category;
      weightEl.textContent = g.weight;
      titleEl.textContent = g.name;
      descEl.textContent = g.description;
      priceEl.textContent = formatPrice(g.price);
      colorEl.textContent = g.color;
      indexEl.textContent = `${String(currentIdx + 1).padStart(2, "0")} / ${String(count).padStart(2, "0")}`;
      renderHeroSizes(g);
      syncMobileHeroUI(currentIdx);
    }

    // Mobile Hero Swipe Showcase + Size Pills
    const heroSizeRow = document.getElementById("heroSizeRow");
    const mobileCarousel = document.getElementById("mobileHeroCarousel");
    const mobileDots = document.getElementById("mobileHeroDots");
    const mobileThumbs = document.getElementById("mobileHeroThumbs");
    let selectedHeroSize = garments[0].sizes[1] || garments[0].sizes[0];
    let mobileDotEls = [];
    let mobileThumbEls = [];

    function renderHeroSizes(g) {
      if (!heroSizeRow) return;
      if (!g.sizes.includes(selectedHeroSize)) {
        selectedHeroSize = g.sizes[1] || g.sizes[0];
      }
      heroSizeRow.innerHTML = "";
      g.sizes.forEach((sz) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = `hero-size-pill ${sz === selectedHeroSize ? "is-selected" : ""}`;
        btn.textContent = sz;
        btn.addEventListener("click", () => {
          selectedHeroSize = sz;
          heroSizeRow.querySelectorAll(".hero-size-pill").forEach((b) => b.classList.toggle("is-selected", b === btn));
        });
        heroSizeRow.appendChild(btn);
      });
    }

    function syncMobileHeroUI(idx) {
      mobileDotEls.forEach((d, i) => d.classList.toggle("is-active", i === idx));
      mobileThumbEls.forEach((t, i) => {
        t.classList.toggle("is-active", i === idx);
        if (i === idx && mobileThumbs) {
          t.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" });
        }
      });
    }

    if (mobileCarousel && mobileDots && mobileThumbs) {
      garments.forEach((g, i) => {
        const slide = document.createElement("div");
        slide.className = "mobile-hero-slide";
        slide.innerHTML = `
          <span class="mobile-hero-badge">${g.weight}</span>
          <img src="${g.image}" alt="${g.name}" />
          <span class="mobile-hero-counter">${String(i + 1).padStart(2, "0")} / ${String(count).padStart(2, "0")}</span>
        `;
        mobileCarousel.appendChild(slide);

        const dot = document.createElement("button");
        dot.type = "button";
        dot.className = `mobile-hero-dot ${i === 0 ? "is-active" : ""}`;
        dot.setAttribute("aria-label", `View ${g.name}`);
        dot.addEventListener("click", () => {
          mobileCarousel.scrollTo({ left: i * mobileCarousel.clientWidth, behavior: "smooth" });
          goTo(i);
        });
        mobileDots.appendChild(dot);
        mobileDotEls.push(dot);

        const thumb = document.createElement("button");
        thumb.type = "button";
        thumb.className = `mobile-hero-thumb ${i === 0 ? "is-active" : ""}`;
        thumb.setAttribute("aria-label", `Select ${g.name}`);
        thumb.innerHTML = `<img src="${g.image}" alt="${g.name}" loading="lazy" />`;
        thumb.addEventListener("click", () => {
          mobileCarousel.scrollTo({ left: i * mobileCarousel.clientWidth, behavior: "smooth" });
          goTo(i);
        });
        mobileThumbs.appendChild(thumb);
        mobileThumbEls.push(thumb);
      });

      let scrollSyncTimer = null;
      mobileCarousel.addEventListener("scroll", () => {
        clearTimeout(scrollSyncTimer);
        scrollSyncTimer = setTimeout(() => {
          const w = mobileCarousel.clientWidth || 1;
          const idx = clamp(Math.round(mobileCarousel.scrollLeft / w), 0, count - 1);
          if (idx !== currentIdx) {
            goTo(idx);
          }
        }, 60);
      }, { passive: true });
    }

    function goTo(idx) {
      const wrapped = ((idx % count) + count) % count;
      // Find shortest angular delta
      let delta = wrapped - currentIdx;
      if (delta > count / 2) delta -= count;
      if (delta < -count / 2) delta += count;
      currentIdx = wrapped;
      currentRot -= delta * stepDeg;
      applyRotation(currentRot);
      updateInfo(garments[currentIdx]);
    }

    document.getElementById("turntablePrev").addEventListener("click", () => goTo(currentIdx - 1));
    document.getElementById("turntableNext").addEventListener("click", () => goTo(currentIdx + 1));

    // Pointer drag rotation
    let dragging = false;
    let startPointerAngle = 0;
    let startRot = 0;

    function getPointerAngle(e) {
      const rect = disc.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      return (Math.atan2(e.clientY - cy, e.clientX - cx) * 180) / Math.PI;
    }

    disc.addEventListener("pointerdown", (e) => {
      if (e.target.closest(".garment-plate")) return;
      dragging = true;
      ring.classList.add("is-dragging");
      startPointerAngle = getPointerAngle(e);
      startRot = currentRot;
      disc.setPointerCapture(e.pointerId);
    });

    disc.addEventListener("pointermove", (e) => {
      if (!dragging) return;
      const angle = getPointerAngle(e);
      currentRot = startRot + (angle - startPointerAngle);
      applyRotation(currentRot);
    });

    function endDrag() {
      if (!dragging) return;
      dragging = false;
      ring.classList.remove("is-dragging");
      const snappedSteps = Math.round(-currentRot / stepDeg);
      currentRot = -snappedSteps * stepDeg;
      currentIdx = ((snappedSteps % count) + count) % count;
      applyRotation(currentRot);
      updateInfo(garments[currentIdx]);
    }

    disc.addEventListener("pointerup", endDrag);
    disc.addEventListener("pointercancel", endDrag);

    // Inspect Modal with orbiting hardware/fabric details
    const overlay = document.getElementById("inspectOverlay");
    const inspectImg = document.getElementById("inspectImage");
    const inspectTitle = document.getElementById("inspectTitle");
    const inspectMeta = document.getElementById("inspectMeta");
    const inspectOrbit = document.getElementById("inspectOrbit");

    document.getElementById("inspectGarmentBtn").addEventListener("click", () => {
      const g = garments[currentIdx];
      inspectImg.src = g.image;
      inspectImg.alt = g.name;
      inspectTitle.textContent = g.name;
      inspectMeta.textContent = `${g.weight} · ${formatPrice(g.price)}`;
      inspectOrbit.innerHTML = "";
      const positions = [
        { left: "12%", top: "18%" },
        { left: "88%", top: "22%" },
        { left: "10%", top: "80%" },
        { left: "88%", top: "78%" },
      ];
      g.details.forEach((detail, i) => {
        const chip = document.createElement("span");
        chip.className = "orbit-chip";
        chip.textContent = detail;
        chip.style.left = positions[i % positions.length].left;
        chip.style.top = positions[i % positions.length].top;
        chip.style.transform = "translate(-50%, -50%)";
        chip.style.animationDelay = `${i * 70}ms`;
        inspectOrbit.appendChild(chip);
      });
      overlay.removeAttribute("hidden");
    });

    document.getElementById("inspectClose").addEventListener("click", () => overlay.setAttribute("hidden", ""));
    overlay.addEventListener("click", (e) => {
      if (e.target === overlay) overlay.setAttribute("hidden", "");
    });

    document.getElementById("heroAddBtn").addEventListener("click", () => {
      const g = garments[currentIdx];
      const chosenSize = (window.innerWidth <= 768 && selectedHeroSize) ? selectedHeroSize : (g.sizes[1] || g.sizes[0]);
      addToCapsule(g, chosenSize);
      showToast(`Added ${g.name} (${chosenSize})`);
      if (window.innerWidth > 768) {
        document.getElementById("capsule").scrollIntoView({ behavior: "smooth" });
      }
    });

    layoutPlates();
    updateInfo(garments[0]);
    window.addEventListener("resize", layoutPlates);
  }

  /* ========================================================================
     2. BUILD YOUR CAPSULE
     ======================================================================== */
  function addToCapsule(garment, size) {
    const key = `${garment.id}::${size}`;
    const existing = capsuleState.get(key);
    if (existing) {
      existing.qty += 1;
    } else {
      capsuleState.set(key, { garment, size, qty: 1 });
    }
    renderCapsule();
  }

  function removeOneFromCapsule(key) {
    const existing = capsuleState.get(key);
    if (!existing) return;
    existing.qty -= 1;
    if (existing.qty <= 0) capsuleState.delete(key);
    renderCapsule();
  }

  function renderCapsule() {
    const boardEmpty = document.getElementById("boardEmpty");
    const boardItems = document.getElementById("boardItems");
    const ticketLines = document.getElementById("ticketLines");
    const ticketTotal = document.getElementById("ticketTotal");
    const ticketCount = document.getElementById("ticketItemCount");
    const headerBagCount = document.getElementById("headerBagCount");
    const mobileBarCount = document.getElementById("mobileBarCount");
    const mobileBarTotal = document.getElementById("mobileBarTotal");
    const preorderText = document.getElementById("ticketPreorderText");

    boardItems.innerHTML = "";
    ticketLines.innerHTML = "";

    let totalQty = 0;
    let totalAmount = 0;
    const summaryNames = [];

    capsuleState.forEach(({ garment, size, qty }, key) => {
      totalQty += qty;
      totalAmount += garment.price * qty;
      summaryNames.push(`${qty}× ${garment.name} (${size})`);

      const piece = document.createElement("button");
      piece.type = "button";
      piece.className = "board-piece";
      piece.title = `Remove one ${garment.name} (${size})`;
      piece.innerHTML = `
        <img src="${garment.image}" alt="${garment.name}" />
        ${qty > 1 ? `<span class="board-qty-badge">×${qty}</span>` : ""}
      `;
      piece.addEventListener("click", () => removeOneFromCapsule(key));
      boardItems.appendChild(piece);

      const li = document.createElement("li");
      li.className = "ticket-line";
      li.innerHTML = `
        <span>${qty}× ${garment.name} (${size})</span>
        <strong>${formatPrice(garment.price * qty)}</strong>
      `;
      ticketLines.appendChild(li);
    });

    boardEmpty.style.display = totalQty > 0 ? "none" : "flex";
    ticketCount.textContent = `${totalQty} ${totalQty === 1 ? "piece" : "pieces"}`;
    ticketTotal.textContent = formatPrice(totalAmount);
    headerBagCount.textContent = String(totalQty);
    if (mobileBarCount) mobileBarCount.textContent = String(totalQty);
    if (mobileBarTotal) mobileBarTotal.textContent = formatPrice(totalAmount);

    if (totalQty > 0) {
      preorderText.textContent = `${totalQty} pcs · ${formatPrice(totalAmount)}`;
    } else {
      preorderText.textContent = "None selected yet";
    }

    renderBagSheet(totalQty);
  }

  function renderBagSheet(totalQty) {
    const list = document.getElementById("bagSheetList");
    const countEl = document.getElementById("bagSheetCount");
    if (!list || !countEl) return;

    countEl.textContent = `${totalQty} ${totalQty === 1 ? "piece" : "pieces"} selected`;
    list.innerHTML = "";

    if (capsuleState.size === 0) {
      list.innerHTML = `<div class="sheet-bag-empty">Your outfit bag is empty. Tap + on any garment to add it for your fitting.</div>`;
      return;
    }

    capsuleState.forEach(({ garment, size, qty }, key) => {
      const item = document.createElement("div");
      item.className = "sheet-bag-item";
      item.innerHTML = `
        <img src="${garment.image}" alt="${garment.name}" />
        <div>
          <strong>${garment.name}</strong>
          <span>Size ${size} · ${formatPrice(garment.price * qty)}</span>
        </div>
        <div class="sheet-bag-stepper">
          <button type="button" class="bag-dec" aria-label="Decrease ${garment.name}">
            <i class="ph ph-minus" aria-hidden="true"></i>
          </button>
          <strong>${qty}</strong>
          <button type="button" class="bag-inc" aria-label="Increase ${garment.name}">
            <i class="ph ph-plus" aria-hidden="true"></i>
          </button>
        </div>
      `;
      item.querySelector(".bag-dec").addEventListener("click", () => removeOneFromCapsule(key));
      item.querySelector(".bag-inc").addEventListener("click", () => addToCapsule(garment, size));
      list.appendChild(item);
    });
  }

  let activeSheetGarment = null;
  let activeSheetSize = "";

  function openProductSheet(g) {
    const backdrop = document.getElementById("productSheetBackdrop");
    if (!backdrop) return;
    activeSheetGarment = g;
    activeSheetSize = "";

    document.getElementById("sheetProductImg").src = g.image;
    document.getElementById("sheetProductImg").alt = g.name;
    document.getElementById("sheetProductCat").textContent = g.category;
    document.getElementById("sheetProductTitle").textContent = g.name;
    document.getElementById("sheetProductMeta").textContent = `${g.weight} · ${g.color}`;
    document.getElementById("sheetProductPrice").textContent = formatPrice(g.price);
    document.getElementById("sheetProductDesc").textContent = g.description;

    const detailsWrap = document.getElementById("sheetProductDetails");
    detailsWrap.innerHTML = g.details.map((d) => `<span>${d}</span>`).join("");

    const sizesWrap = document.getElementById("sheetSizeChips");
    sizesWrap.innerHTML = "";
    g.sizes.forEach((sz) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "sheet-size-chip";
      btn.textContent = sz;
      btn.addEventListener("click", () => {
        activeSheetSize = sz;
        sizesWrap.querySelectorAll(".sheet-size-chip").forEach((b) => b.classList.toggle("is-selected", b === btn));
      });
      sizesWrap.appendChild(btn);
    });

    backdrop.removeAttribute("hidden");
  }

  function initBottomSheetsAndNav() {
    const prodBackdrop = document.getElementById("productSheetBackdrop");
    const prodClose = document.getElementById("productSheetClose");
    const prodAdd = document.getElementById("sheetAddToBagBtn");

    prodClose?.addEventListener("click", () => prodBackdrop?.setAttribute("hidden", ""));
    prodBackdrop?.addEventListener("click", (e) => {
      if (e.target === prodBackdrop) prodBackdrop.setAttribute("hidden", "");
    });
    prodAdd?.addEventListener("click", () => {
      if (!activeSheetGarment) return;
      if (!activeSheetSize) {
        showToast("Choose a size before adding this piece");
        document.getElementById("sheetSizeChips")?.focus?.();
        return;
      }
      addToCapsule(activeSheetGarment, activeSheetSize);
      showToast(`Added ${activeSheetGarment.name} (${activeSheetSize})`);
      prodBackdrop?.setAttribute("hidden", "");
    });

    const bagBackdrop = document.getElementById("bagSheetBackdrop");
    const bagClose = document.getElementById("bagSheetClose");
    const bagNavBtn = document.getElementById("mobileBagNavBtn");
    const headerBagPill = document.getElementById("headerBagPill");
    const bagFittingBtn = document.getElementById("bagSheetFittingBtn");
    const wishlistBackdrop = document.getElementById("wishlistSheetBackdrop");
    const wishlistClose = document.getElementById("wishlistSheetClose");
    const wishlistBtn = document.getElementById("mobileWishlistBtn");
    const wishlistNavBtn = document.getElementById("mobileWishlistNavBtn");

    function openBagSheet(e) {
      if (window.innerWidth <= 768 && bagBackdrop) {
        e?.preventDefault();
        bagBackdrop.removeAttribute("hidden");
      }
    }

    bagNavBtn?.addEventListener("click", openBagSheet);
    headerBagPill?.addEventListener("click", openBagSheet);
    bagClose?.addEventListener("click", () => bagBackdrop?.setAttribute("hidden", ""));
    bagBackdrop?.addEventListener("click", (e) => {
      if (e.target === bagBackdrop) bagBackdrop.setAttribute("hidden", "");
    });
    bagFittingBtn?.addEventListener("click", () => bagBackdrop?.setAttribute("hidden", ""));
    function openWishlistSheet() {
      if (window.innerWidth <= 768 && wishlistBackdrop) {
        renderWishlist();
        wishlistBackdrop.removeAttribute("hidden");
      }
    }
    wishlistBtn?.addEventListener("click", openWishlistSheet);
    wishlistNavBtn?.addEventListener("click", openWishlistSheet);
    wishlistClose?.addEventListener("click", () => wishlistBackdrop?.setAttribute("hidden", ""));
    wishlistBackdrop?.addEventListener("click", (e) => {
      if (e.target === wishlistBackdrop) wishlistBackdrop.setAttribute("hidden", "");
    });

    // Bottom Nav active tab highlight
    const navItems = document.querySelectorAll(".bottom-nav-item");
    navItems.forEach((item) => {
      item.addEventListener("click", () => {
        if (item.id === "mobileBagNavBtn") return;
        navItems.forEach((n) => n.classList.remove("is-active"));
        item.classList.add("is-active");
      });
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        prodBackdrop?.setAttribute("hidden", "");
        bagBackdrop?.setAttribute("hidden", "");
        wishlistBackdrop?.setAttribute("hidden", "");
      }
    });
    renderWishlist();
  }

  function initCapsulePicker() {
    const categories = ["All", ...new Set(DATA.signatureGarments.map((g) => g.category))];
    const tabsEl = document.getElementById("capsuleTabs");
    const listEl = document.getElementById("pickerList");
    const searchEl = document.getElementById("catalogSearchInput");
    let activeCat = "All";
    let searchQuery = "";

    function renderTabs() {
      tabsEl.innerHTML = "";
      categories.forEach((cat) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = `tab-btn ${cat === activeCat ? "is-active" : ""}`;
        btn.textContent = cat;
        btn.setAttribute("role", "tab");
        btn.setAttribute("aria-selected", String(cat === activeCat));
        btn.addEventListener("click", () => {
          activeCat = cat;
          renderTabs();
          renderList();
        });
        tabsEl.appendChild(btn);
      });
    }

    function renderList() {
      listEl.innerHTML = "";
      const q = searchQuery.trim().toLowerCase();
      const filtered = DATA.signatureGarments.filter((g) => {
        const matchCat = activeCat === "All" || g.category === activeCat;
        const matchQuery = !q ||
          g.name.toLowerCase().includes(q) ||
          g.category.toLowerCase().includes(q) ||
          g.weight.toLowerCase().includes(q) ||
          g.color.toLowerCase().includes(q);
        return matchCat && matchQuery;
      });

      if (filtered.length === 0) {
        listEl.innerHTML = `<div class="sheet-bag-empty" style="grid-column: 1 / -1;">No pieces match "${searchQuery}". Try another fabric or category.</div>`;
        return;
      }

      filtered.forEach((g) => {
        const row = document.createElement("div");
        row.className = "picker-row";
        const sizeOptions = g.sizes.map((s) => `<option value="${s}">${s}</option>`).join("");
        row.innerHTML = `
          <div class="picker-row-media">
            <img src="${g.image}" alt="${g.name}" loading="lazy" />
          </div>
          <div class="picker-row-info">
            <span class="picker-row-title">${g.name}</span>
            <span class="picker-row-meta">${g.weight} · ${formatPrice(g.price)}</span>
          </div>
          <div class="picker-row-actions">
            <select class="size-select" aria-label="Size for ${g.name}">${sizeOptions}</select>
            <div class="picker-card-tools">
              <button type="button" class="picker-wishlist-btn ${wishlistState.has(g.id) ? "is-saved" : ""}" aria-label="${wishlistState.has(g.id) ? "Remove" : "Save"} ${g.name}">
                <i class="ph ${wishlistState.has(g.id) ? "ph-heart-fill" : "ph-heart"}" aria-hidden="true"></i>
              </button>
              <button type="button" class="icon-circle-btn picker-add-btn" aria-label="Add ${g.name} to capsule">
                <i class="ph ph-plus" aria-hidden="true"></i>
              </button>
            </div>
          </div>
        `;
        const select = row.querySelector("select");
        row.querySelector(".picker-add-btn").addEventListener("click", () => {
          addToCapsule(g, select.value);
          showToast(`Added ${g.name} (${select.value})`);
        });
        row.querySelector(".picker-wishlist-btn").addEventListener("click", () => {
          toggleWishlist(g);
          renderList();
        });
        row.querySelector(".picker-row-media").addEventListener("click", () => openProductSheet(g));
        row.querySelector(".picker-row-info").addEventListener("click", () => openProductSheet(g));
        listEl.appendChild(row);
      });
    }

    if (searchEl) {
      searchEl.addEventListener("input", () => {
        searchQuery = searchEl.value;
        renderList();
      });
    }

    renderTabs();
    renderList();
    renderCapsule();
  }

  /* ========================================================================
     3. CAPSULE SETS
     ======================================================================== */
  function initCapsuleSets() {
    const grid = document.getElementById("setsGrid");
    DATA.capsuleSets.forEach((set, idx) => {
      const card = document.createElement("article");
      card.className = "set-card";
      card.innerHTML = `
        <div>
          <div class="set-card-top">
            <span class="set-tag">${set.tag}</span>
            <span class="set-rating"><i class="ph-fill ph-star" aria-hidden="true"></i> ${set.rating}</span>
          </div>
          <img src="${set.image}" alt="${set.title}" loading="lazy" />
          <h4 class="set-title">${set.title}</h4>
          <p class="set-items">${set.items}</p>
        </div>
        <div class="set-bottom">
          <div class="set-prices">
            <del>${formatPrice(set.originalPrice)}</del>
            <strong>${formatPrice(set.price)}</strong>
          </div>
          <button type="button" class="btn btn-secondary">Add</button>
        </div>
      `;
      card.querySelector("button").addEventListener("click", () => {
        const g = DATA.signatureGarments[idx % DATA.signatureGarments.length];
        addToCapsule(g, g.sizes[0]);
        document.getElementById("capsule").scrollIntoView({ behavior: "smooth" });
      });
      grid.appendChild(card);
    });
  }

  /* ========================================================================
     4. INSIDE THE STUDIO (EXPANDING STRIPS + MOBILE TAP OVERRIDE)
     ======================================================================== */
  function initStudioStrips() {
    const track = document.getElementById("stripsTrack");
    let openIdx = 0;
    let tapLockScrollY = null;

    const stripEls = DATA.studioStrips.map((s, i) => {
      const el = document.createElement("div");
      el.className = `studio-strip ${i === 0 ? "is-open" : ""}`;
      el.innerHTML = `
        <img src="${s.image}" alt="${s.title}" loading="lazy" />
        <div class="strip-scrim"></div>
        <span class="strip-vertical-label">${s.title}</span>
        <div class="strip-open-copy">
          <h3>${s.title}</h3>
          <p>${s.caption}</p>
        </div>
      `;
      el.addEventListener("mouseenter", () => {
        if (window.innerWidth > 640) openStrip(i);
      });
      el.addEventListener("click", () => {
        openStrip(i);
        tapLockScrollY = window.scrollY;
      });
      track.appendChild(el);
      return el;
    });

    function openStrip(idx) {
      openIdx = idx;
      stripEls.forEach((el, i) => el.classList.toggle("is-open", i === idx));
    }

    // Mobile scroll-driven opening with tap override
    window.addEventListener("scroll", () => {
      if (window.innerWidth > 640) return;
      if (tapLockScrollY !== null) {
        if (Math.abs(window.scrollY - tapLockScrollY) < window.innerHeight * 0.33) return;
        tapLockScrollY = null;
      }
      const targetY = window.innerHeight * 0.55;
      stripEls.forEach((el, i) => {
        const rect = el.getBoundingClientRect();
        if (rect.top <= targetY && rect.bottom >= targetY && openIdx !== i) {
          openStrip(i);
        }
      });
    }, { passive: true });
  }

  /* ========================================================================
     5. TEXTILE REEL (PINNED HORIZONTAL SCROLL + JELLY RIBBON)
     ======================================================================== */
  function initTextileReel() {
    const section = document.getElementById("textile-reel");
    const track = document.getElementById("reelTrack");
    const counter = document.getElementById("reelCounter");
    const progressFill = document.getElementById("reelProgressFill");
    const swapWord = document.getElementById("reelSwapWord");

    const words = ["Woven", "Dyed", "Tailored"];
    let wordIdx = 0;
    if (!prefersReducedMotion) {
      setInterval(() => {
        wordIdx = (wordIdx + 1) % words.length;
        swapWord.textContent = words[wordIdx];
      }, 2400);
    }

    const cards = DATA.textileReel.map((item) => {
      const card = document.createElement("article");
      card.className = "reel-card";
      card.innerHTML = `
        <div>
          <span class="reel-num">${item.num}</span>
          <img src="${item.image}" alt="${item.name}" loading="lazy" />
        </div>
        <div>
          <h3>${item.name}</h3>
          <div class="reel-spec">${item.spec}</div>
          <p class="reel-note">${item.note}</p>
        </div>
      `;
      track.appendChild(card);
      return card;
    });

    let reelTop = 0;
    let reelSpan = 1;
    let maxX = 0;
    let currentX = 0;
    let lastShownIdx = -1;

    function measure() {
      const rect = section.getBoundingClientRect();
      reelTop = rect.top + window.scrollY;
      reelSpan = Math.max(1, section.offsetHeight - window.innerHeight);
      maxX = Math.max(0, track.scrollWidth - window.innerWidth + 48);
    }

    measure();
    window.addEventListener("resize", measure);

    // Jelly ribbon state
    const jellyPath = document.getElementById("jellyPath");
    const jellyTextPath = document.getElementById("jellyTextPath");
    const jellyWrap = document.getElementById("jellyRibbonWrap");
    let pointerOffsetY = 0;
    let ribbonOffset = 0;

    jellyWrap.addEventListener("pointermove", (e) => {
      const rect = jellyWrap.getBoundingClientRect();
      const rel = (e.clientY - rect.top) / rect.height - 0.5;
      pointerOffsetY = clamp(rel * 44, -22, 22);
    });
    jellyWrap.addEventListener("pointerleave", () => {
      pointerOffsetY = 0;
    });

    function tick(time) {
      if (window.innerWidth <= 768) {
        track.style.transform = "";
        cards.forEach((c) => { c.style.transform = ""; });
        requestAnimationFrame(tick);
        return;
      }
      const y = window.scrollY;
      const inView = y + window.innerHeight >= reelTop - 100 && y <= reelTop + section.offsetHeight + 100;

      if (inView) {
        const p = clamp((y - reelTop) / reelSpan, 0, 1);
        const targetX = -p * maxX;
        currentX += (targetX - currentX) * (prefersReducedMotion ? 1 : 0.12);

        const velocity = targetX - currentX;
        const wobble = prefersReducedMotion ? 0 : clamp(velocity * 0.03, -6, 6);

        track.style.transform = `translate3d(${currentX.toFixed(1)}px, 0, 0)`;
        cards.forEach((c) => {
          c.style.transform = `rotate(${wobble.toFixed(2)}deg)`;
        });

        progressFill.style.width = `${(p * 100).toFixed(1)}%`;
        const idx = clamp(Math.floor(p * cards.length), 0, cards.length - 1);
        if (idx !== lastShownIdx) {
          lastShownIdx = idx;
          counter.textContent = `${String(idx + 1).padStart(2, "0")} / ${String(cards.length).padStart(2, "0")}`;
        }

        if (!prefersReducedMotion) {
          const wave = Math.sin(time * 0.0022) * 16 + pointerOffsetY;
          jellyPath.setAttribute("d", `M 0 45 Q 360 ${45 - wave} 720 45 T 1440 45`);
          ribbonOffset = (ribbonOffset - 0.04) % 50;
          jellyTextPath.setAttribute("startOffset", `${ribbonOffset}%`);
        }
      }
      // Mobile native horizontal scroll progress for Textile Reel
    const reelViewport = section.querySelector(".reel-viewport");
    if (reelViewport) {
      reelViewport.addEventListener("scroll", () => {
        if (window.innerWidth > 768) return;
        const maxScroll = Math.max(1, reelViewport.scrollWidth - reelViewport.clientWidth);
        const p = clamp(reelViewport.scrollLeft / maxScroll, 0, 1);
        progressFill.style.width = `${(p * 100).toFixed(1)}%`;
        const idx = clamp(Math.round(p * (cards.length - 1)), 0, cards.length - 1);
        counter.textContent = `${String(idx + 1).padStart(2, "0")} / ${String(cards.length).padStart(2, "0")}`;
      }, { passive: true });
    }

    requestAnimationFrame(tick);
    }

    // Mobile native horizontal scroll progress for Textile Reel
    const reelViewport = section.querySelector(".reel-viewport");
    if (reelViewport) {
      reelViewport.addEventListener("scroll", () => {
        if (window.innerWidth > 768) return;
        const maxScroll = Math.max(1, reelViewport.scrollWidth - reelViewport.clientWidth);
        const p = clamp(reelViewport.scrollLeft / maxScroll, 0, 1);
        progressFill.style.width = `${(p * 100).toFixed(1)}%`;
        const idx = clamp(Math.round(p * (cards.length - 1)), 0, cards.length - 1);
        counter.textContent = `${String(idx + 1).padStart(2, "0")} / ${String(cards.length).padStart(2, "0")}`;
      }, { passive: true });
    }

    requestAnimationFrame(tick);
  }

  /* ========================================================================
     6. OFFERS SLIDER
     ======================================================================== */
  function initOffers() {
    let idx = 0;
    const badge = document.getElementById("offerBadge");
    const title = document.getElementById("offerTitle");
    const sub = document.getElementById("offerSubtitle");
    const img = document.getElementById("offerImage");
    const copyLabel = document.getElementById("copyCodeLabel");
    const dotsWrap = document.getElementById("offerDots");

    function render() {
      const o = DATA.offers[idx];
      badge.textContent = o.badge;
      title.textContent = o.title;
      sub.textContent = o.subtitle;
      img.src = o.image;
      img.alt = o.title;
      copyLabel.textContent = `Copy code: ${o.code}`;

      dotsWrap.innerHTML = "";
      DATA.offers.forEach((_, i) => {
        const dot = document.createElement("button");
        dot.type = "button";
        dot.className = `offer-dot ${i === idx ? "is-active" : ""}`;
        dot.setAttribute("aria-label", `Offer ${i + 1}`);
        dot.addEventListener("click", () => {
          idx = i;
          render();
        });
        dotsWrap.appendChild(dot);
      });
    }

    document.getElementById("offerPrev").addEventListener("click", () => {
      idx = (idx - 1 + DATA.offers.length) % DATA.offers.length;
      render();
    });
    document.getElementById("offerNext").addEventListener("click", () => {
      idx = (idx + 1) % DATA.offers.length;
      render();
    });
    document.getElementById("copyCodeBtn").addEventListener("click", () => {
      const code = DATA.offers[idx].code;
      navigator.clipboard?.writeText(code).catch(() => {});
      copyLabel.textContent = `Copied: ${code}`;
      setTimeout(() => {
        copyLabel.textContent = `Copy code: ${DATA.offers[idx].code}`;
      }, 1800);
    });

    render();
  }

  /* ========================================================================
     7. THE LOOKBOOK (SCROLL-DRIVEN 3D PAGE TURNS, ZERO DEPTH WHEN FLAT)
     ======================================================================== */
  function initLookbook() {
    const section = document.getElementById("lookbook");
    const book = document.getElementById("bookContainer");
    const chipsWrap = document.getElementById("chapterChips");
    const chapters = DATA.lookbookChapters;

    // Leaf 0 = Cover (front = cover, back = chapter 0 photo)
    // Leaf i (1..chapters.length-1) = chapter i-1 list on front, chapter i photo on back
    // Final static back page = last chapter list
    const leaves = [];

    // Cover leaf
    const coverLeaf = document.createElement("div");
    coverLeaf.className = "book-leaf";
    coverLeaf.innerHTML = `
      <div class="book-face book-cover-front">
        <h3>ZAYLO</h3>
        <span>AUTUMN / WINTER LOOKBOOK</span>
      </div>
      <div class="book-face book-face-back">
        <div class="book-photo-wrap">
          <img src="${chapters[0].image}" alt="${chapters[0].title}" loading="lazy" />
          <div class="book-photo-caption">
            <h4>${chapters[0].title}</h4>
            <span>${chapters[0].subtitle}</span>
          </div>
        </div>
      </div>
    `;
    book.appendChild(coverLeaf);
    leaves.push(coverLeaf);

    chapters.forEach((ch, idx) => {
      const leaf = document.createElement("div");
      leaf.className = "book-leaf";
      const nextCh = chapters[idx + 1];
      const itemsHtml = ch.items
        .map(
          (item) => `
          <li>
            <div class="book-item-row">
              <span class="book-item-name">${item.name}</span>
              <span class="book-item-dots"></span>
              <span class="book-item-price">${formatPrice(item.price)}</span>
            </div>
            <div class="book-item-spec">${item.spec} · ${item.stock}</div>
          </li>`
        )
        .join("");

      const backHtml = nextCh
        ? `<div class="book-photo-wrap">
             <img src="${nextCh.image}" alt="${nextCh.title}" loading="lazy" />
             <div class="book-photo-caption">
               <h4>${nextCh.title}</h4>
               <span>${nextCh.subtitle}</span>
             </div>
           </div>`
        : `<div class="book-cover-front" style="height:100%;display:flex;flex-direction:column;justify-content:center;align-items:center;">
             <h3>18 PRINCESS ST</h3>
             <span>FORT KOCHI, KERALA</span>
           </div>`;

      leaf.innerHTML = `
        <div class="book-face">
          <div>
            <h4 class="book-list-title">${ch.title}</h4>
            <ul class="book-items">${itemsHtml}</ul>
          </div>
          <span class="book-item-spec">Page ${idx + 1} of ${chapters.length}</span>
        </div>
        <div class="book-face book-face-back">${backHtml}</div>
      `;
      book.appendChild(leaf);
      leaves.push(leaf);
    });

    // Mobile single-page lookbook card (used on <= 640px)
    const stage = document.getElementById("bookStage");
    const mobileCard = document.createElement("div");
    mobileCard.className = "mobile-lookbook-card";
    stage.appendChild(mobileCard);

    function renderMobileLookbook(idx) {
      if (idx === 0) {
        const first = chapters[0];
        mobileCard.innerHTML = `
          <div class="mobile-lookbook-cover">
            <img src="${first.image}" alt="${first.title}" loading="lazy" />
            <div class="mobile-lookbook-cover-scrim"></div>
            <div class="mobile-lookbook-cover-copy">
              <span>AUTUMN / WINTER LOOKBOOK</span>
              <h3>ZAYLO</h3>
              <p>Select a category above to browse pieces and prices.</p>
            </div>
          </div>
        `;
        return;
      }
      const ch = chapters[idx - 1];
      const itemsHtml = ch.items
        .map(
          (item) => `
          <li>
            <div class="book-item-row">
              <span class="book-item-name">${item.name}</span>
              <span class="book-item-dots"></span>
              <span class="book-item-price">${formatPrice(item.price)}</span>
            </div>
            <div class="book-item-spec">${item.spec} · ${item.stock}</div>
          </li>`
        )
        .join("");
      mobileCard.innerHTML = `
        <div class="mobile-lookbook-photo">
          <img src="${ch.image}" alt="${ch.title}" loading="lazy" />
          <div class="book-photo-caption">
            <h4>${ch.title}</h4>
            <span>${ch.subtitle}</span>
          </div>
        </div>
        <div class="mobile-lookbook-list">
          <ul class="book-items">${itemsHtml}</ul>
        </div>
      `;
    }

    // Chapter chips
    const chipLabels = ["Cover", ...chapters.map((c) => c.title)];
    let mobileChapterIdx = 0;
    const chipBtns = chipLabels.map((label, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `chapter-chip ${idx === 0 ? "is-active" : ""}`;
      btn.textContent = label;
      btn.addEventListener("click", () => {
        if (window.innerWidth <= 768) {
          mobileChapterIdx = idx;
          chipBtns.forEach((b, i) => b.classList.toggle("is-active", i === idx));
          renderMobileLookbook(idx);
          return;
        }
        const rect = section.getBoundingClientRect();
        const top = rect.top + window.scrollY;
        const span = Math.max(1, section.offsetHeight - window.innerHeight);
        const targetScroll = top + (idx / leaves.length) * span;
        window.scrollTo({ top: targetScroll, behavior: "smooth" });
      });
      chipsWrap.appendChild(btn);
      return btn;
    });
    renderMobileLookbook(0);

    // Touch swipe left/right on Mobile Lookbook Card
    let lbStartX = null;
    mobileCard.addEventListener("touchstart", (e) => {
      lbStartX = e.targetTouches[0].clientX;
    }, { passive: true });
    mobileCard.addEventListener("touchend", (e) => {
      if (lbStartX === null) return;
      const dx = lbStartX - e.changedTouches[0].clientX;
      lbStartX = null;
      if (Math.abs(dx) < 50) return;
      const next = clamp(mobileChapterIdx + (dx > 0 ? 1 : -1), 0, chipLabels.length - 1);
      if (next !== mobileChapterIdx) {
        mobileChapterIdx = next;
        chipBtns.forEach((b, i) => b.classList.toggle("is-active", i === next));
        renderMobileLookbook(next);
      }
    }, { passive: true });

    let secTop = 0;
    let secSpan = 1;
    let p = 0;
    let lastRenderedP = -1;

    function measure() {
      const rect = section.getBoundingClientRect();
      secTop = rect.top + window.scrollY;
      secSpan = Math.max(1, section.offsetHeight - window.innerHeight);
    }

    measure();
    window.addEventListener("resize", measure);

    function tick() {
      const y = window.scrollY;
      const inView = y + window.innerHeight >= secTop - 150 && y <= secTop + section.offsetHeight + 150;
      if (inView) {
        const target = clamp((y - secTop) / secSpan, 0, 1) * leaves.length;
        p += (target - p) * (prefersReducedMotion ? 1 : 0.12);

        if (Math.abs(p - lastRenderedP) > 0.001) {
          lastRenderedP = p;
          const activeChip = clamp(Math.round(p), 0, chipBtns.length - 1);
          chipBtns.forEach((b, i) => b.classList.toggle("is-active", i === activeChip));

          // Center closed cover on desktop
          const isMobile = window.innerWidth <= 768;
          if (!isMobile) {
            const openShift = clamp(p, 0, 1);
            const offsetPx = Math.round((-0.25 + openShift * 0.25) * book.clientWidth);
            book.style.transform = `translate3d(${offsetPx}px, 0, 0)`;
          } else {
            book.style.transform = "none";
          }

          leaves.forEach((leaf, i) => {
            const raw = clamp((p - i - 0.08) / 0.84, 0, 1);
            const t = easeInOut(raw);
            if (t === 0) {
              // Flat on right pile: exact zero 3D depth for crisp text
              leaf.style.transform = "rotateY(0deg)";
              leaf.style.zIndex = String(leaves.length - i);
            } else if (t === 1) {
              // Flat on left pile: exact zero 3D depth
              leaf.style.transform = "rotateY(-180deg)";
              leaf.style.zIndex = String(i + 1);
            } else {
              const lift = Math.sin(Math.PI * t) * 26;
              leaf.style.transform = `translateZ(${lift.toFixed(1)}px) rotateY(${(-180 * t).toFixed(2)}deg)`;
              leaf.style.zIndex = String(leaves.length + 10);
            }
          });
        }
      }
      // Mobile native horizontal scroll progress for Textile Reel
    const reelViewport = section.querySelector(".reel-viewport");
    if (reelViewport) {
      reelViewport.addEventListener("scroll", () => {
        if (window.innerWidth > 768) return;
        const maxScroll = Math.max(1, reelViewport.scrollWidth - reelViewport.clientWidth);
        const p = clamp(reelViewport.scrollLeft / maxScroll, 0, 1);
        progressFill.style.width = `${(p * 100).toFixed(1)}%`;
        const idx = clamp(Math.round(p * (cards.length - 1)), 0, cards.length - 1);
        counter.textContent = `${String(idx + 1).padStart(2, "0")} / ${String(cards.length).padStart(2, "0")}`;
      }, { passive: true });
    }

    requestAnimationFrame(tick);
    }

    // Mobile native horizontal scroll progress for Textile Reel
    const reelViewport = section.querySelector(".reel-viewport");
    if (reelViewport) {
      reelViewport.addEventListener("scroll", () => {
        if (window.innerWidth > 768) return;
        const maxScroll = Math.max(1, reelViewport.scrollWidth - reelViewport.clientWidth);
        const p = clamp(reelViewport.scrollLeft / maxScroll, 0, 1);
        progressFill.style.width = `${(p * 100).toFixed(1)}%`;
        const idx = clamp(Math.round(p * (cards.length - 1)), 0, cards.length - 1);
        counter.textContent = `${String(idx + 1).padStart(2, "0")} / ${String(cards.length).padStart(2, "0")}`;
      }, { passive: true });
    }

    requestAnimationFrame(tick);
  }

  /* ========================================================================
     8. RAW VS. WASHED SPLIT-FRAME WIPE
     ======================================================================== */
  function initCompareWipe() {
    const frame = document.getElementById("compareFrame");
    const afterLayer = document.getElementById("compareAfterLayer");
    const handle = document.getElementById("compareHandle");
    let pct = 50;
    let touched = false;

    function setPct(v) {
      pct = clamp(v, 5, 95);
      afterLayer.style.clipPath = `inset(0 0 0 ${pct}%)`;
      handle.style.left = `${pct}%`;
      handle.setAttribute("aria-valuenow", String(Math.round(pct)));
    }

    function updateFromPointer(e) {
      const rect = frame.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width) * 100;
      setPct(x);
    }

    let dragging = false;
    frame.addEventListener("pointerdown", (e) => {
      touched = true;
      dragging = true;
      frame.setPointerCapture(e.pointerId);
      updateFromPointer(e);
    });
    frame.addEventListener("pointermove", (e) => {
      if (dragging) updateFromPointer(e);
    });
    frame.addEventListener("pointerup", () => { dragging = false; });
    frame.addEventListener("pointercancel", () => { dragging = false; });

    handle.addEventListener("keydown", (e) => {
      touched = true;
      if (e.key === "ArrowLeft") setPct(pct - 4);
      if (e.key === "ArrowRight") setPct(pct + 4);
    });

    if (!prefersReducedMotion) {
      function sweep(time) {
        if (!touched) {
          setPct(50 + Math.sin(time * 0.0012) * 22);
          requestAnimationFrame(sweep);
        }
      }
      requestAnimationFrame(sweep);
    }
  }

  /* ========================================================================
     9. IN THE SHOWROOM (MARQUEE CARDS + DETAIL DRAWER)
     ======================================================================== */
  function initShowroom() {
    const marquee = document.getElementById("showroomMarquee");
    const track = document.getElementById("showroomTrack");
    const drawer = document.getElementById("showroomDetailDrawer");
    const detailDay = document.getElementById("detailDay");
    const detailTitle = document.getElementById("detailTitle");
    const detailDesc = document.getElementById("detailDesc");

    const items = [...DATA.showroomNights, ...DATA.showroomNights];
    let activeEl = null;

    items.forEach((n) => {
      const card = document.createElement("article");
      card.className = "night-card";
      card.innerHTML = `
        <div class="night-media">
          <img src="${n.image}" alt="${n.title}" loading="lazy" />
          <span class="night-day-pill">${n.day}</span>
        </div>
        <div class="night-bar">
          <strong>${n.title}</strong>
          <span class="night-arrow"><i class="ph ph-arrow-up-right" aria-hidden="true"></i></span>
        </div>
      `;

      function openCard() {
        if (activeEl) activeEl.classList.remove("is-active");
        activeEl = card;
        card.classList.add("is-active");
        marquee.classList.add("is-paused");
        detailDay.textContent = `${n.day} · ${n.category}`;
        detailTitle.textContent = n.title;
        detailDesc.textContent = n.description;
        drawer.removeAttribute("hidden");
      }

      card.addEventListener("mouseenter", openCard);
      card.addEventListener("click", openCard);
      track.appendChild(card);
    });

    marquee.addEventListener("mouseleave", () => {
      marquee.classList.remove("is-paused");
    });
  }

  /* ========================================================================
     10. BOOK A PRIVATE FITTING
     ======================================================================== */
  function initFittingForm() {
    const dateChips = document.getElementById("dateChips");
    const timeChips = document.getElementById("timeChips");
    const zoneGrid = document.getElementById("zoneGrid");
    const ticketDate = document.getElementById("ticketDate");
    const ticketTime = document.getElementById("ticketTime");
    const ticketZone = document.getElementById("ticketZone");
    const ticketGuests = document.getElementById("ticketGuests");
    const zoneImg = document.getElementById("fittingZoneImage");
    const guestCountEl = document.getElementById("guestCount");
    const formError = document.getElementById("formError");
    const formSuccess = document.getElementById("formSuccess");
    const stamp = document.getElementById("ticketStamp");

    let selectedDate = "";
    let selectedTime = "";
    let selectedZone = "";
    let guests = 1;

    // Next 7 days
    const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const today = new Date();

    for (let i = 0; i < 7; i++) {
      const d = new Date(today);
      d.setDate(today.getDate() + i);
      const isClosed = !DATA.hours[d.getDay()];
      const label = i === 0 ? "Today" : `${days[d.getDay()]} ${d.getDate()} ${months[d.getMonth()]}`;

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "choice-chip";
      btn.textContent = isClosed ? `${label} (Closed)` : label;
      btn.disabled = isClosed;

      btn.addEventListener("click", () => {
        dateChips.querySelectorAll(".choice-chip").forEach((c) => c.classList.remove("is-selected"));
        btn.classList.add("is-selected");
        selectedDate = label;
        ticketDate.textContent = label;
        stamp.setAttribute("hidden", "");
        formSuccess.setAttribute("hidden", "");
      });
      dateChips.appendChild(btn);
    }

    const slots = ["11:00", "12:30", "14:00", "16:00", "17:30"];
    slots.forEach((slot) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "choice-chip";
      btn.textContent = slot;
      btn.addEventListener("click", () => {
        timeChips.querySelectorAll(".choice-chip").forEach((c) => c.classList.remove("is-selected"));
        btn.classList.add("is-selected");
        selectedTime = slot;
        ticketTime.textContent = slot;
        stamp.setAttribute("hidden", "");
        formSuccess.setAttribute("hidden", "");
      });
      timeChips.appendChild(btn);
    });
    ticketTime.textContent = "Not selected";

    DATA.fittingZones.forEach((z, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "zone-card";
      btn.innerHTML = `
        <img src="${z.image}" alt="${z.name}" loading="lazy" />
        <div>
          <strong>${z.name}</strong>
          <span>${z.note}</span>
        </div>
      `;
      btn.addEventListener("click", () => {
        zoneGrid.querySelectorAll(".zone-card").forEach((c) => c.classList.remove("is-selected"));
        btn.classList.add("is-selected");
        ticketZone.textContent = z.name;
        selectedZone = z.name;
        zoneImg.src = z.image;
        stamp.setAttribute("hidden", "");
        formSuccess.setAttribute("hidden", "");
      });
      zoneGrid.appendChild(btn);
    });

    document.getElementById("guestMinus").addEventListener("click", () => {
      guests = Math.max(1, guests - 1);
      guestCountEl.textContent = String(guests);
      ticketGuests.textContent = `${guests} ${guests === 1 ? "guest" : "guests"}`;
    });
    document.getElementById("guestPlus").addEventListener("click", () => {
      guests = Math.min(6, guests + 1);
      guestCountEl.textContent = String(guests);
      ticketGuests.textContent = `${guests} ${guests === 1 ? "guest" : "guests"}`;
    });

    document.getElementById("fittingForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const name = document.getElementById("guestName").value.trim();
      const phone = document.getElementById("guestPhone").value.trim();
      if (!name || !phone || !selectedDate || !selectedTime || !selectedZone) {
        formError.textContent = "Choose a day, time and studio room, then enter your name and phone number to request a fitting.";
        formError.removeAttribute("hidden");
        formSuccess.setAttribute("hidden", "");
        return;
      }
      formError.setAttribute("hidden", "");
      stamp.removeAttribute("hidden");
      formSuccess.textContent = "Your fitting request is confirmed. We’ll keep your selected pieces ready.";
      formSuccess.removeAttribute("hidden");
    });
  }

  /* ========================================================================
     BOOT
     ======================================================================== */
  initHeader();
  initTurntable();
  initCapsulePicker();
  initBottomSheetsAndNav();
  initCapsuleSets();
  initStudioStrips();
  initTextileReel();
  initOffers();
  initLookbook();
  initCompareWipe();
  initShowroom();
  initFittingForm();
})();
