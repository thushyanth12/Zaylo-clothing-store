/**
 * ZAYLO — Interactive Storefront Engine
 * Driven by window.STORE_DATA (js/data.js)
 */
(function () {
  "use strict";

  const DATA = window.STORE_DATA;
  if (!DATA) return;

  const reducedMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  const mobileLayout = window.matchMedia("(max-width: 768px)");
  const drawerLayout = window.matchMedia("(max-width: 1024px)");
  let prefersReducedMotion = reducedMotionQuery.matches;
  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
  const easeInOut = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
  const inrFormatter = new Intl.NumberFormat("en-IN");
  const formatPrice = (amount) => `${DATA.brand.currency}${inrFormatter.format(amount)}`;

  // Shared Capsule State: key = `${garmentId}::${size}`
  const capsuleState = new Map();
  const wishlistState = new Set();
  let toastTimer = null;
  let cartPopupTimer = null;

  function showToast(msg, options = {}) {
    const toast = document.getElementById("mobileToast");
    if (!toast) return;
    toast.replaceChildren();
    if (options.heart) {
      const icon = document.createElement("i");
      icon.className = options.heart === "saved" ? "ph-fill ph-heart toast-heart" : "ph ph-heart";
      icon.setAttribute("aria-hidden", "true");
      toast.appendChild(icon);
    }
    const text = document.createElement("span");
    text.textContent = msg;
    toast.appendChild(text);
    toast.setAttribute("hidden", "");
    void toast.offsetWidth;
    toast.removeAttribute("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toast.setAttribute("hidden", "");
    }, 2200);
  }

  function hideCartPopup() {
    const popup = document.getElementById("cartPopup");
    if (popup) popup.setAttribute("hidden", "");
    clearTimeout(cartPopupTimer);
  }

  function showCartPopup(garment, size) {
    const popup = document.getElementById("cartPopup");
    if (!popup) {
      showToast(`Added ${garment.name}${size ? " (" + size + ")" : ""}`);
      return;
    }

    let totalQty = 0;
    let totalAmount = 0;
    capsuleState.forEach(({ garment: item, qty }) => {
      totalQty += qty * (item.parts?.length || 1);
      totalAmount += item.price * qty;
    });

    const img = document.getElementById("cartPopupImg");
    const nameEl = document.getElementById("cartPopupName");
    const metaEl = document.getElementById("cartPopupMeta");
    const summaryEl = document.getElementById("cartPopupSummary");

    if (img) {
      img.src = garment.image;
      img.alt = garment.name;
    }
    if (nameEl) nameEl.textContent = garment.name;
    if (metaEl) metaEl.textContent = `${size ? "Size " + size : "Size not selected"} · ${formatPrice(garment.price)}`;
    if (summaryEl) {
      summaryEl.textContent = `${totalQty} ${totalQty === 1 ? "piece" : "pieces"} in bag · ${formatPrice(totalAmount)}`;
    }

    // Re-trigger entry animation cleanly without touching scroll
    popup.setAttribute("hidden", "");
    void popup.offsetWidth;
    popup.removeAttribute("hidden");

    clearTimeout(cartPopupTimer);
    cartPopupTimer = setTimeout(hideCartPopup, 4000);
  }

  function renderWishlist() {
    const saved = DATA.signatureGarments.filter((g) => wishlistState.has(g.id));
    const count = saved.length;
    const headerCount = document.getElementById("headerWishlistCount");
    const mobileCount = document.getElementById("mobileWishlistCount");
    const drawerCount = document.getElementById("drawerWishlistCount");
    const list = document.getElementById("wishlistSheetList");
    const label = document.getElementById("wishlistSheetCount");
    [headerCount, mobileCount, drawerCount].forEach((el) => {
      if (!el) return;
      el.textContent = String(count);
      el.toggleAttribute("hidden", count === 0);
    });
    if (!list || !label) return;
    label.textContent = count ? `${count} ${count === 1 ? "piece" : "pieces"} saved` : "Nothing saved yet";
    list.innerHTML = count ? "" : '<div class="sheet-bag-empty">Save pieces as you browse the catalogue. They stay separate from your bag.</div>';
    saved.forEach((g) => {
      const item = document.createElement("div");
      item.className = "sheet-bag-item";
      item.innerHTML = `
        <img src="${g.image}" alt="${g.name}" />
        <div>
          <strong>${g.name}</strong>
          <span>${g.weight} · ${formatPrice(g.price)}</span>
        </div>
        <button type="button" class="icon-circle-btn" aria-label="Remove ${g.name} from wishlist">
          <i class="ph ph-x" aria-hidden="true"></i>
        </button>
      `;
      item.querySelector("button").addEventListener("click", () => {
        wishlistState.delete(g.id);
        renderWishlist();
        syncWishlistUI();
      });
      const thumbnail = item.querySelector("img");
      thumbnail.tabIndex = 0;
      thumbnail.setAttribute("role", "button");
      thumbnail.setAttribute("aria-label", "View " + g.name);
      thumbnail.addEventListener("keydown", e => {
        if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openProductSheet(g); }
      });
      thumbnail.addEventListener("click", () => openProductSheet(g));
      list.appendChild(item);
    });
  }

  let syncWishlistUI = () => {};

  function toggleWishlist(garment) {
    const wasSaved = wishlistState.has(garment.id);
    if (wasSaved) {
      wishlistState.delete(garment.id);
      showToast("Removed from wishlist", { heart: "removed" });
    } else {
      wishlistState.add(garment.id);
      showToast("Added to wishlist", { heart: "saved" });
    }
    renderWishlist();
    syncWishlistUI(garment.id, !wasSaved);
  }

  /* ========================================================================
     0. MOBILE DRAWER & LIVE OPENING HOURS
     ======================================================================== */
  function studioNow() {
    const fields = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", hourCycle: "h23",
    }).formatToParts(new Date());
    const f = Object.fromEntries(fields.map(({type, value}) => [type, value]));
    return new Date(Date.UTC(+f.year, f.month - 1, +f.day, +f.hour, +f.minute));
  }

  function clearPreview() {
    document.getElementById("ticketStamp").hidden = true;
    document.getElementById("formSuccess").hidden = true;
    document.getElementById("formError").hidden = true;
  }

  function initHeader() {
    const hoursDetail = document.getElementById("heroHoursDetail");
    function showHours() {
      if (!hoursDetail) return;
      const now = studioNow();
      const dayInfo = DATA.hours[now.getUTCDay()];
      let isOpenNow = false;
      if (!dayInfo) {
        hoursDetail.textContent = "Closed Mondays · Opens Tue 10:30";
      } else {
        const [oh, om] = dayInfo.open.split(":").map(Number);
        const [ch, cm] = dayInfo.close.split(":").map(Number);
        const mins = now.getUTCHours() * 60 + now.getUTCMinutes();
        const openMins = oh * 60 + om;
        const closeMins = ch * 60 + cm;
        if (mins >= openMins && mins < closeMins) {
          isOpenNow = true;
          hoursDetail.textContent = `Open until ${dayInfo.close}`;
        } else if (mins < openMins) {
          hoursDetail.textContent = `Opens today at ${dayInfo.open}`;
        } else {
          hoursDetail.textContent = `Closed · ${dayInfo.label}`;
        }
      }
      hoursDetail.classList.toggle("is-open", isOpenNow);
    }

    showHours();
    setInterval(showHours, 30000);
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
    drawer.querySelectorAll("a, button").forEach((item) => {
      item.addEventListener("click", closeMenu);
    });

    // Mobile Quick Search Bar
    const searchBtn = document.getElementById("mobileSearchBtn");
    const searchBar = document.getElementById("mobileSearchBar");
    const searchInput = document.getElementById("mobileGlobalSearch");
    const searchClose = document.getElementById("mobileSearchClose");
    const catalogSearch = document.getElementById("catalogSearchInput");

    function closeMenu() {
      drawer.hidden = true;
      menuBtn.setAttribute("aria-expanded", "false");
      searchBar.hidden = true;
    }
    menuBtn.addEventListener("click", () => { searchBar.hidden = true; });
    document.addEventListener("keydown", e => {
      if (e.key === "Escape" && (!drawer.hidden || !searchBar.hidden)) {
        const target = !drawer.hidden ? menuBtn : searchBtn;
        closeMenu();
        target.focus();
      }
    });
    document.addEventListener("click", e => {
      if (!e.target.closest("#mobileMenuBtn, #mobileSearchBtn, #mobileDrawer, #mobileSearchBar")) closeMenu();
    });
    window.addEventListener("resize", () => {
      if (!drawerLayout.matches) closeMenu();
      else if (!mobileLayout.matches) searchBar.hidden = true;
    });
    if (searchBtn && searchBar && searchInput) {
      searchBtn.addEventListener("click", () => {
        drawer.hidden = true;
        menuBtn.setAttribute("aria-expanded", "false");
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
          document.getElementById("catalogue")?.scrollIntoView({ behavior: "smooth" });
        }
      });
    }
  }

  /* ========================================================================
     1. HERO SCROLL PUSH-IN (Name + Cutout Locked Together)
     ======================================================================== */
  function initHero() {
    const hero = document.getElementById("hero");
    const camera = document.getElementById("heroCamera");
    if (!hero || !camera) return;

    let rafId = null;

    function updatePushIn() {
      rafId = null;
      prefersReducedMotion = reducedMotionQuery.matches;
      if (prefersReducedMotion || mobileLayout.matches) {
        camera.style.transform = "none";
        return;
      }
      const heroH = Math.max(1, hero.offsetHeight);
      const progress = clamp(window.scrollY / heroH, 0, 1);
      const scale = 1 + progress * 0.12;
      camera.style.transform = `scale(${scale.toFixed(4)})`;
    }

    function onScroll() {
      if (rafId !== null) return;
      rafId = requestAnimationFrame(updatePushIn);
    }

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", updatePushIn);
    reducedMotionQuery.addEventListener("change", updatePushIn);
    updatePushIn();
  }

  /* ========================================================================
     2. PRODUCT CATALOGUE & BAG STATE
     ======================================================================== */
  function addToCapsule(garment, size, quantity = 1) {
    const key = `${garment.id}::${size}`;
    const existing = capsuleState.get(key);
    if (existing) {
      existing.qty += quantity;
    } else {
      capsuleState.set(key, { garment, size, qty: quantity });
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
    const headerBagCount = document.getElementById("headerBagCount");
    const mobileBarCount = document.getElementById("mobileBarCount");
    const mobileBarTotal = document.getElementById("mobileBarTotal");
    const preorderText = document.getElementById("ticketPreorderText");

    let totalQty = 0;
    let totalAmount = 0;

    capsuleState.forEach(({ garment, qty }) => {
      totalQty += qty * (garment.parts?.length || 1);
      totalAmount += garment.price * qty;
    });

    [headerBagCount, mobileBarCount].forEach((el) => {
      if (!el) return;
      el.textContent = String(totalQty);
      el.toggleAttribute("hidden", totalQty === 0);
    });
    if (mobileBarTotal) mobileBarTotal.textContent = formatPrice(totalAmount);

    if (preorderText) {
      preorderText.textContent = totalQty > 0 ? `${totalQty} pcs · ${formatPrice(totalAmount)}` : "None selected yet";
    }

    if (totalQty && preorderText) {
      const selections = Array.from(capsuleState.values(), ({garment, size, qty}) =>
        garment.name + " (" + (size || "Size not selected") + ") × " + qty);
      preorderText.textContent = selections.join(", ") + " · " + formatPrice(totalAmount);
    }
    clearPreview();
    renderBagSheet(totalQty);
  }

  function renderBagSheet(totalQty) {
    const list = document.getElementById("bagSheetList");
    const countEl = document.getElementById("bagSheetCount");
    if (!list || !countEl) return;

    countEl.textContent = `${totalQty} ${totalQty === 1 ? "piece" : "pieces"} in bag`;
    list.innerHTML = "";

    if (capsuleState.size === 0) {
      list.innerHTML = `<div class="sheet-bag-empty">Your bag is empty. Add pieces from the catalogue for the fitting demo.</div>`;
      return;
    }

    capsuleState.forEach(({ garment, size, qty }, key) => {
      const item = document.createElement("div");
      item.className = "sheet-bag-item";
      item.innerHTML = `
        <img src="${garment.image}" alt="${garment.name}" />
        <div>
          <strong>${garment.name}</strong>
          <span>${garment.parts ? garment.parts.map((part,i) => part.name + " (" + size.split(" / ")[i] + ")").join("<br>") : size ? "Size " + size : "Size not selected"} · ${formatPrice(garment.price * qty)}</span>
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
      if (!size) {
        const edit = document.createElement("button");
        edit.type = "button";
        edit.className = "bag-size-edit";
        edit.textContent = "Select size";
        edit.setAttribute("aria-label", "Select size for " + garment.name);
        edit.onclick = () => openProductSheet(garment);
        item.querySelector("span").after(edit);
      }
      item.querySelector(".bag-dec").addEventListener("click", () => removeOneFromCapsule(key));
      item.querySelector(".bag-inc").addEventListener("click", () => addToCapsule(garment, size));
      list.appendChild(item);
    });
  }

  let selectedFilters = new Set();
  function matchingSize(g) {
    const matches = g.sizes.filter(size => selectedFilters.has(size));
    return g.sizes.length === 1 ? g.sizes[0] : (matches.length === 1 ? matches[0] : "");
  }
  let activeSheetGarment = null;
  let activeSheetSize = "";

  function syncQuickViewWishlist() {
    const btn = document.getElementById("sheetWishlistBtn");
    const label = document.getElementById("sheetWishlistLabel");
    if (!btn || !label || !activeSheetGarment) return;
    const saved = wishlistState.has(activeSheetGarment.id);
    btn.classList.toggle("is-saved", saved);
    const icon = btn.querySelector("i");
    if (icon) icon.className = saved ? "ph-fill ph-heart" : "ph ph-heart";
    label.textContent = saved ? "Wishlisted" : "Save";
  }

  function openProductSheet(g) {
    const backdrop = document.getElementById("productSheetBackdrop");
    if (!backdrop) return;
    activeSheetGarment = g;
    const bag = document.getElementById("bagSheetBackdrop");
    backdrop.dataset.fromBag = String(!bag.hidden);
    bag.hidden = true;
    document.querySelector("#sheetAddToBagBtn span").textContent =
      capsuleState.has(g.id + "::") ? "Update size" : "Add to cart";
    hideCartPopup();
    const wishlist = document.getElementById("wishlistSheetBackdrop");
    backdrop.dataset.fromWishlist = String(!wishlist.hidden);
    wishlist.hidden = true;
    document.getElementById("sheetWishlistBtn").hidden = !!g.parts;
    document.getElementById("sheetProductDetails").hidden = !!g.parts;
    document.querySelector(".sheet-product-footer").classList.toggle("set-footer", !!g.parts);
    activeSheetSize = "";

    document.getElementById("sheetProductImg").src = g.image;
    document.getElementById("sheetProductImg").alt = g.name;
    document.getElementById("sheetProductCat").textContent = g.category;
    const stockEl = document.getElementById("sheetProductStock");
    if (stockEl) stockEl.textContent = g.stock || "In Stock";
    document.getElementById("sheetProductTitle").textContent = g.name;
    document.getElementById("sheetProductMeta").textContent = `${g.weight} · ${g.color}`;
    document.getElementById("sheetProductPrice").textContent = formatPrice(g.price);
    document.getElementById("sheetProductDesc").textContent = g.description;

    const detailsWrap = document.getElementById("sheetProductDetails");
    detailsWrap.innerHTML = g.details.map((d) => `<span>${d}</span>`).join("");

    const sizesWrap = document.getElementById("sheetSizeChips");
    const sizeSection = document.getElementById("sheetSizeSection");
    sizesWrap.innerHTML = "";
    const parts = g.parts || [g];
    const sizes = parts.map(matchingSize);
    sizeSection.hidden = !g.parts && g.sizes.length === 1;
    function updateSelection() {
      activeSheetSize = sizes.every(Boolean) ? sizes.join(" / ") : "";
    }
    parts.forEach((part, i) => {
      const group = document.createElement("div");
      group.className = "size-group";
      if (g.parts) {
        const label = document.createElement("span");
        label.className = "group-label";
        label.textContent = part.name;
        group.appendChild(label);
      }
      part.sizes.forEach(sz => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "sheet-size-chip";
        btn.textContent = sz;
        btn.classList.toggle("is-selected", sizes[i] === sz);
        btn.setAttribute("aria-pressed", String(sizes[i] === sz));
        btn.addEventListener("click", () => {
          sizes[i] = sz;
          group.querySelectorAll("button").forEach(b => {
            b.classList.toggle("is-selected", b === btn);
            b.setAttribute("aria-pressed", String(b === btn));
          });
          updateSelection();
        });
        group.appendChild(btn);
      });
      sizesWrap.appendChild(group);
    });
    updateSelection();
    document.querySelector(".sheet-product-body").scrollTop = 0;

    syncQuickViewWishlist();
    backdrop.removeAttribute("hidden");
    document.getElementById("productSheetClose").focus({preventScroll:true});
  }

  function initBottomSheetsAndNav() {
    const prodBackdrop = document.getElementById("productSheetBackdrop");
    const prodClose = document.getElementById("productSheetClose");
    const prodAdd = document.getElementById("sheetAddToBagBtn");
    const prodWish = document.getElementById("sheetWishlistBtn");

    function closeProduct() {
      prodBackdrop.hidden = true;
      if (prodBackdrop.dataset.fromBag === "true") return openBagSheet();
      if (prodBackdrop.dataset.fromWishlist === "true") {
        openWishlistSheet();
        const thumbnail = Array.from(wishlistBackdrop.querySelectorAll("img")).find(img => img.alt === activeSheetGarment.name);
        (thumbnail || wishlistClose).focus();
      } else if (activeSheetGarment) {
        const selector = activeSheetGarment.parts ? ".set-card" : ".product-card";
        const card = Array.from(document.querySelectorAll(selector)).find(el => el.querySelector("img").alt === activeSheetGarment.name);
        card?.querySelector(".card-add-btn, .set-bottom button")?.focus({preventScroll:true});
      }
    }
    prodClose?.addEventListener("click", closeProduct);
    prodBackdrop?.addEventListener("click", (e) => {
      if (e.target === prodBackdrop) closeProduct();
    });
    prodWish?.addEventListener("click", () => {
      if (!activeSheetGarment) return;
      toggleWishlist(activeSheetGarment);
      syncQuickViewWishlist();
    });
    prodAdd?.addEventListener("click", () => {
      if (!activeSheetGarment) return;
      if (!activeSheetSize) {
        document.querySelector(".size-group:not(:has(.is-selected)) button")?.focus();
        showToast("Choose a size for each piece");
        return;
      }
      // Assign the chosen size to an existing unsized line without adding another item.
      const pendingKey = activeSheetGarment.id + "::";
      const pending = capsuleState.get(pendingKey);
      if (pending) capsuleState.delete(pendingKey);
      addToCapsule(activeSheetGarment, activeSheetSize, pending?.qty);
      prodBackdrop?.setAttribute("hidden", "");
      if (pending) {
        if (prodBackdrop.dataset.fromBag === "true") openBagSheet();
        else showToast("Size updated to " + activeSheetSize);
        return;
      }
      showCartPopup(activeSheetGarment, activeSheetSize);
    });

    const cartPopup = document.getElementById("cartPopup");
    const cartPopupClose = document.getElementById("cartPopupClose");
    const cartPopupContinue = document.getElementById("cartPopupContinue");
    const cartPopupViewBag = document.getElementById("cartPopupViewBag");

    cartPopupClose?.addEventListener("click", hideCartPopup);
    cartPopupContinue?.addEventListener("click", hideCartPopup);
    cartPopup?.addEventListener("mouseenter", () => clearTimeout(cartPopupTimer));
    cartPopup?.addEventListener("mouseleave", () => {
      clearTimeout(cartPopupTimer);
      cartPopupTimer = setTimeout(hideCartPopup, 2500);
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
      e?.preventDefault();
      hideCartPopup();
      bagBackdrop.hidden = false;
      bagClose.focus({preventScroll:true});
    }

    cartPopupViewBag?.addEventListener("click", openBagSheet);
    bagNavBtn?.addEventListener("click", openBagSheet);
    headerBagPill?.addEventListener("click", openBagSheet);
    bagClose?.addEventListener("click", () => bagBackdrop?.setAttribute("hidden", ""));
    bagBackdrop?.addEventListener("click", (e) => {
      if (e.target === bagBackdrop) bagBackdrop.setAttribute("hidden", "");
    });
    bagFittingBtn?.addEventListener("click", () => bagBackdrop?.setAttribute("hidden", ""));

    function openWishlistSheet() {
      if (wishlistBackdrop) {
        renderWishlist();
        hideCartPopup();
        wishlistBackdrop.removeAttribute("hidden");
        wishlistClose.focus({preventScroll:true});
      }
    }
    wishlistBtn?.addEventListener("click", openWishlistSheet);
    document.getElementById("drawerWishlistBtn").addEventListener("click", openWishlistSheet);
    wishlistNavBtn?.addEventListener("click", openWishlistSheet);
    wishlistClose?.addEventListener("click", () => wishlistBackdrop?.setAttribute("hidden", ""));
    wishlistBackdrop?.addEventListener("click", (e) => {
      if (e.target === wishlistBackdrop) wishlistBackdrop.setAttribute("hidden", "");
    });

    document.addEventListener("keydown", e => {
      if (e.key !== "Tab") return;
      const dialog = document.querySelector(".bottom-sheet-backdrop:not([hidden]), .catalogue-filters.is-open");
      if (!dialog) return;
      const stops = Array.from(dialog.querySelectorAll("button:enabled,a[href],input:enabled,[tabindex='0']")).filter(el => el.getClientRects().length);
      if (!stops.length) return;
      if (!dialog.contains(document.activeElement) || document.activeElement === (e.shiftKey ? stops[0] : stops.at(-1))) {
        e.preventDefault();
        (e.shiftKey ? stops.at(-1) : stops[0]).focus();
      }
    });
    // Keep the bottom tabs in sync with scrolling, drawer links and the hero CTA.
    const tabs = Array.from(document.querySelectorAll("a.bottom-nav-item"), link => ({
      link, section: document.getElementById(link.dataset.nav)
    }));
    const tabObserver = new IntersectionObserver(() => {
      for (const { link, section } of tabs) {
        const { top, bottom } = section.getBoundingClientRect();
        const current = top <= 100 && bottom > 100;
        link.classList.toggle("is-active", current);
        if (current) link.setAttribute("aria-current", "location");
        else link.removeAttribute("aria-current");
      }
    }, { rootMargin: "-100px 0px 0px 0px" });
    tabs.forEach(({ section }) => tabObserver.observe(section));

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        hideCartPopup();
        if (!prodBackdrop.hidden) return closeProduct();
        bagBackdrop?.setAttribute("hidden", "");
        wishlistBackdrop?.setAttribute("hidden", "");
      }
    });
    renderWishlist();
  }

  function initCatalogue() {
    const gridEl = document.getElementById("catalogueGrid");
    const workspace = document.getElementById("catalogueWorkspace");
    const filtersPanel = document.getElementById("catalogueFilters");
    const filterBackdrop = document.getElementById("filterDrawerBackdrop");
    const filterToggleBtn = document.getElementById("filterToggleBtn");
    const filterCloseBtn = document.getElementById("filterDrawerClose");
    const filterBadge = document.getElementById("filterActiveBadge");
    const resultCountEl = document.getElementById("catalogResultCount");
    const chipsWrap = document.getElementById("activeFilterChips");
    const resetBtn = document.getElementById("filterResetBtn");
    const searchEl = document.getElementById("catalogSearchInput");
    const sortEl = document.getElementById("catalogSortSelect");

    const catListEl = document.getElementById("filterCategoryList");
    const sizeGridEl = document.getElementById("filterSizeGrid");
    const priceListEl = document.getElementById("filterPriceList");
    const stockListEl = document.getElementById("filterStockList");

    if (!gridEl) return;

    const garments = DATA.signatureGarments;
    const categories = ["All", ...new Set(garments.map((g) => g.category))];
    const allSizes = ["S", "M", "L", "XL", "30", "32", "34", "36", "One Size"];
    const priceOptions = [
      { id: "all", label: "All prices" },
      { id: "under-1000", label: "Under ₹1,000" },
      { id: "1000-1999", label: "₹1,000 – ₹1,999" },
      { id: "2000-plus", label: "₹2,000+" },
    ];
    const stockOptions = [
      { id: "all", label: "All items" },
      { id: "In Stock", label: "In Stock" },
      { id: "Low Stock", label: "Low Stock" },
    ];

    const state = {
      category: "All",
      sizes: new Set(),
      price: "all",
      stock: "all",
      sort: "featured",
      query: "",
      desktopFiltersOpen: true,
    };

    selectedFilters = state.sizes;

    function isMobileFilters() {
      return drawerLayout.matches;
    }

    function closeMobileFilterDrawer() {
      filtersPanel?.classList.remove("is-open");
      filterBackdrop?.setAttribute("hidden", "");
      if (isMobileFilters() && filterToggleBtn) {
        filterToggleBtn.setAttribute("aria-expanded", "false");
      }
    }

    function syncFilterRailState() {
      if (!workspace || !filterToggleBtn) return;
      if (isMobileFilters()) {
        workspace.classList.remove("filters-collapsed");
        filterToggleBtn.setAttribute("aria-expanded", String(filtersPanel?.classList.contains("is-open") || false));
      } else {
        closeMobileFilterDrawer();
        workspace.classList.toggle("filters-collapsed", !state.desktopFiltersOpen);
        filterToggleBtn.setAttribute("aria-expanded", String(state.desktopFiltersOpen));
      }
    }

    filterToggleBtn?.addEventListener("click", () => {
      if (isMobileFilters()) {
        const willOpen = !filtersPanel?.classList.contains("is-open");
        filtersPanel?.classList.toggle("is-open", willOpen);
        filterBackdrop?.toggleAttribute("hidden", !willOpen);
        filterToggleBtn.setAttribute("aria-expanded", String(willOpen));
        if (willOpen) filterCloseBtn.focus();
      } else {
        state.desktopFiltersOpen = !state.desktopFiltersOpen;
        syncFilterRailState();
      }
    });

    filterCloseBtn?.addEventListener("click", closeMobileFilterDrawer);
    filterBackdrop?.addEventListener("click", closeMobileFilterDrawer);
    window.addEventListener("resize", syncFilterRailState);
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") closeMobileFilterDrawer();
    });

    function matchesPrice(price, rule) {
      if (rule === "under-1000") return price < 1000;
      if (rule === "1000-1999") return price >= 1000 && price <= 1999;
      if (rule === "2000-plus") return price >= 2000;
      return true;
    }

    function getFiltered() {
      const q = state.query.trim().toLowerCase();
      const list = garments.filter((g) => {
        if (state.category !== "All" && g.category !== state.category) return false;
        if (state.sizes.size > 0 && !g.sizes.some((s) => state.sizes.has(s))) return false;
        if (!matchesPrice(g.price, state.price)) return false;
        if (state.stock !== "all" && (g.stock || "In Stock") !== state.stock) return false;
        if (q) {
          const hay = `${g.name} ${g.category} ${g.weight} ${g.description}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });

      if (state.sort === "price-asc") list.sort((a, b) => a.price - b.price);
      if (state.sort === "price-desc") list.sort((a, b) => b.price - a.price);
      if (state.sort === "name-asc") list.sort((a, b) => a.name.localeCompare(b.name));
      return list;
    }

    function resetAllFilters() {
      state.category = "All";
      state.sizes.clear();
      state.price = "all";
      state.stock = "all";
      state.query = "";
      if (searchEl) searchEl.value = "";
      const mobileSearch = document.getElementById("mobileGlobalSearch");
      if (mobileSearch) mobileSearch.value = "";
      renderAll();
    }

    resetBtn?.addEventListener("click", resetAllFilters);

    function renderFilterControls() {
      catListEl.innerHTML = "";
      categories.forEach((cat) => {
        const count = cat === "All" ? garments.length : garments.filter((g) => g.category === cat).length;
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = `filter-option-btn ${state.category === cat ? "is-selected" : ""}`;
        btn.innerHTML = `<span>${cat}</span><span class="filter-option-count">${count}</span>`;
        btn.addEventListener("click", () => {
          state.category = cat;
          renderAll();
        });
        catListEl.appendChild(btn);
      });

      sizeGridEl.innerHTML = "";
      allSizes.forEach((sz) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = `filter-size-btn ${state.sizes.has(sz) ? "is-selected" : ""}`;
        btn.textContent = sz;
        btn.addEventListener("click", () => {
          if (state.sizes.has(sz)) state.sizes.delete(sz);
          else state.sizes.add(sz);
          renderAll();
        });
        sizeGridEl.appendChild(btn);
      });

      priceListEl.innerHTML = "";
      priceOptions.forEach((opt) => {
        const count = garments.filter((g) => matchesPrice(g.price, opt.id)).length;
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = `filter-option-btn ${state.price === opt.id ? "is-selected" : ""}`;
        btn.innerHTML = `<span>${opt.label}</span><span class="filter-option-count">${count}</span>`;
        btn.addEventListener("click", () => {
          state.price = opt.id;
          renderAll();
        });
        priceListEl.appendChild(btn);
      });

      stockListEl.innerHTML = "";
      stockOptions.forEach((opt) => {
        const count = opt.id === "all" ? garments.length : garments.filter((g) => (g.stock || "In Stock") === opt.id).length;
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = `filter-option-btn ${state.stock === opt.id ? "is-selected" : ""}`;
        btn.innerHTML = `<span>${opt.label}</span><span class="filter-option-count">${count}</span>`;
        btn.addEventListener("click", () => {
          state.stock = opt.id;
          renderAll();
        });
        stockListEl.appendChild(btn);
      });
    }

    function renderActiveChips() {
      const chips = [];
      if (state.category !== "All") chips.push({ label: state.category, clear: () => { state.category = "All"; } });
      state.sizes.forEach((sz) => chips.push({ label: `Size ${sz}`, clear: () => { state.sizes.delete(sz); } }));
      if (state.price !== "all") {
        const pLabel = priceOptions.find((o) => o.id === state.price)?.label || state.price;
        chips.push({ label: pLabel, clear: () => { state.price = "all"; } });
      }
      if (state.stock !== "all") chips.push({ label: state.stock, clear: () => { state.stock = "all"; } });
      if (state.query.trim()) chips.push({ label: `"${state.query.trim()}"`, clear: () => { state.query = ""; if (searchEl) searchEl.value = ""; } });

      const count = chips.length;
      if (filterBadge) {
        filterBadge.textContent = String(count);
        filterBadge.toggleAttribute("hidden", count === 0);
      }
      if (resetBtn) resetBtn.toggleAttribute("hidden", count === 0);

      if (!chipsWrap) return;
      chipsWrap.innerHTML = "";
      chipsWrap.toggleAttribute("hidden", count === 0);
      if (count === 0) return;

      chips.forEach((c) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "active-chip";
        btn.innerHTML = `<span>${c.label}</span><i class="ph ph-x" aria-hidden="true"></i>`;
        btn.addEventListener("click", () => {
          c.clear();
          renderAll();
        });
        chipsWrap.appendChild(btn);
      });

      const clearAll = document.createElement("button");
      clearAll.type = "button";
      clearAll.className = "active-chip-clear";
      clearAll.textContent = "Clear all";
      clearAll.addEventListener("click", resetAllFilters);
      chipsWrap.appendChild(clearAll);
    }

    function renderGrid() {
      const filtered = getFiltered();
      if (resultCountEl) {
        resultCountEl.textContent = `${filtered.length} of ${garments.length} ${garments.length === 1 ? "piece" : "pieces"}`;
      }
      gridEl.innerHTML = "";

      if (filtered.length === 0) {
        const empty = document.createElement("div");
        empty.className = "catalogue-empty";
        empty.innerHTML = `
          <i class="ph ph-coat-hanger" aria-hidden="true"></i>
          <strong>No garments match those filters</strong>
          <p>Try widening the size, price bracket, or search terms to see more pieces.</p>
          <button type="button" class="btn btn-primary">Reset filters</button>
        `;
        empty.querySelector("button").addEventListener("click", resetAllFilters);
        gridEl.appendChild(empty);
        return;
      }

      filtered.forEach((g) => {
        const card = document.createElement("article");
        card.className = "product-card";
        const isSaved = wishlistState.has(g.id);

        card.innerHTML = `
          <div class="product-card-media">
            <img src="${g.image}" alt="${g.name}" loading="lazy" />
            ${g.stock === "Low Stock" ? `<span class="product-stock-tag">Low Stock</span>` : ""}
            <button type="button" class="product-wishlist-btn ${isSaved ? "is-saved" : ""}" data-garment-id="${g.id}" aria-pressed="${isSaved}" aria-label="${isSaved ? "Remove" : "Save"} ${g.name}">
              <i class="${isSaved ? "ph-fill ph-heart" : "ph ph-heart"}" aria-hidden="true"></i>
            </button>
          </div>
          <div class="product-card-body">
            <span class="product-card-meta">${g.category} · ${g.weight}</span>
            <div class="product-card-top">
              <h3 class="product-card-title">${g.name}</h3>
              <span class="product-card-price">${formatPrice(g.price)}</span>
            </div>
          </div>
          <div class="product-card-actions">
            <button type="button" class="card-add-btn">Add to cart</button>
          </div>
        `;

        const body = card.querySelector(".product-card-body");
        body.tabIndex = 0;
        body.setAttribute("role", "button");
        body.setAttribute("aria-label", "View " + g.name);
        body.addEventListener("keydown", (e) => {
          if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openProductSheet(g); }
        });
        card.querySelector(".card-add-btn").addEventListener("click", (e) => {
          e.stopPropagation();
          const chosen = matchingSize(g);
          addToCapsule(g, chosen);
          showCartPopup(g, chosen);
        });

        card.querySelector(".product-wishlist-btn").addEventListener("click", (e) => {
          e.stopPropagation();
          toggleWishlist(g);
        });

        card.querySelector(".product-card-media").addEventListener("click", () => openProductSheet(g));
        card.querySelector(".product-card-body").addEventListener("click", () => openProductSheet(g));
        gridEl.appendChild(card);
      });
    }

    function renderAll() {
      renderFilterControls();
      renderActiveChips();
      renderGrid();
    }

    syncWishlistUI = (justToggledId, didSave) => {
      gridEl.querySelectorAll(".product-wishlist-btn[data-garment-id]").forEach((btn) => {
        const gid = btn.dataset.garmentId;
        const saved = wishlistState.has(gid);
        btn.classList.toggle("is-saved", saved);
        btn.setAttribute("aria-pressed", String(saved));
        const icon = btn.querySelector("i");
        if (icon) icon.className = saved ? "ph-fill ph-heart" : "ph ph-heart";
        if (gid === justToggledId && didSave) {
          btn.classList.remove("is-popping");
          void btn.offsetWidth;
          btn.classList.add("is-popping");
          setTimeout(() => btn.classList.remove("is-popping"), 450);
        }
      });
      syncQuickViewWishlist();
    };

    searchEl?.addEventListener("input", () => {
      state.query = searchEl.value;
      document.getElementById("mobileGlobalSearch").value = state.query;
      renderAll();
    });

    sortEl?.addEventListener("change", () => {
      state.sort = sortEl.value;
      renderGrid();
    });

    syncFilterRailState();
    renderAll();
    renderCapsule();
  }

  /* ========================================================================
     3. CAPSULE SETS
     ======================================================================== */
  function initCapsuleSets() {
    const grid = document.getElementById("setsGrid");
    DATA.capsuleSets.forEach((set) => {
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
      card.querySelector("button").addEventListener("click", (e) => {
        e.stopPropagation();
        const parts = set.productIds.map(id => DATA.signatureGarments.find(g => g.id === id));
        openProductSheet({
          ...set, parts, name: set.title, category: "Outfit set",
          weight: parts.length + " pieces", color: set.tag,
          description: set.items, details: [],
          stock: parts.some(g => g.stock === "Low Stock") ? "Low Stock" : "In Stock",
        });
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
     5. TEXTILE REEL (BUTTON-CONTROLLED + JELLY RIBBON)
     ======================================================================== */
  function initTextileReel() {
    const section = document.getElementById("textile-reel");
    const track = document.getElementById("reelTrack");
    const viewport = section.querySelector(".reel-viewport");
    const counter = document.getElementById("reelCounter");
    const progressFill = document.getElementById("reelProgressFill");
    const swapWord = document.getElementById("reelSwapWord");
    const prevBtn = document.getElementById("reelPrev");
    const nextBtn = document.getElementById("reelNext");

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

    let desktopIndex = 0;
    let desktopMaxIndex = 0;

    function updateDesktopReel() {
      if (mobileLayout.matches) return;
      track.style.setProperty("--first-card", desktopIndex);
      const last = desktopIndex + cards.length - desktopMaxIndex;
      const pad = value => String(value).padStart(2, "0");
      counter.textContent = `${pad(desktopIndex + 1)}–${pad(last)} / ${pad(cards.length)}`;
      const progress = desktopMaxIndex > 0 ? desktopIndex / desktopMaxIndex : 0;
      progressFill.style.width = `${(progress * 100).toFixed(1)}%`;
      prevBtn.disabled = desktopIndex === 0;
      nextBtn.disabled = desktopIndex >= desktopMaxIndex;
    }

    function measureDesktopReel() {
      if (mobileLayout.matches) {
        updateMobileReel();
        return;
      }
      // Desktop translates the track. Clear any native scroll left by mobile swiping.
      viewport.scrollLeft = 0;
      const style = getComputedStyle(track);
      const visible = Number(style.getPropertyValue("--visible-cards"));
      desktopMaxIndex = Math.max(0, cards.length - visible);
      desktopIndex = clamp(desktopIndex, 0, desktopMaxIndex);
      updateDesktopReel();
    }

    prevBtn.addEventListener("click", () => {
      desktopIndex = Math.max(0, desktopIndex - 1);
      updateDesktopReel();
    });

    nextBtn.addEventListener("click", () => {
      desktopIndex = Math.min(desktopMaxIndex, desktopIndex + 1);
      updateDesktopReel();
    });

    new ResizeObserver(measureDesktopReel).observe(viewport);
    mobileLayout.addEventListener("change", measureDesktopReel);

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
      if (window.innerWidth > 768 && !prefersReducedMotion) {
        const wave = Math.sin(time * 0.0022) * 16 + pointerOffsetY;
        jellyPath.setAttribute("d", `M 0 45 Q 360 ${45 - wave} 720 45 T 1440 45`);
        ribbonOffset = (ribbonOffset - 0.04) % 50;
        jellyTextPath.setAttribute("startOffset", `${ribbonOffset}%`);
      }
      requestAnimationFrame(tick);
    }

    function updateMobileReel() {
      if (!mobileLayout.matches) return;
      const maxScroll = Math.max(1, viewport.scrollWidth - viewport.clientWidth);
      const p = clamp(viewport.scrollLeft / maxScroll, 0, 1);
      progressFill.style.width = `${(p * 100).toFixed(1)}%`;
      const step = cards[1].offsetLeft - cards[0].offsetLeft;
      const idx = p >= 0.999 ? cards.length - 1 : clamp(Math.round(viewport.scrollLeft / step), 0, cards.length - 1);
      counter.textContent = `${String(idx + 1).padStart(2, "0")} / ${String(cards.length).padStart(2, "0")}`;
    }
    viewport.addEventListener("scroll", updateMobileReel, { passive: true });

    measureDesktopReel();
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
    document.getElementById("copyCodeBtn").addEventListener("click", async () => {
      const code = DATA.offers[idx].code;
      try {
        await navigator.clipboard.writeText(code);
      } catch {
        copyLabel.textContent = "Copy manually: " + code;
        window.getSelection()?.selectAllChildren(copyLabel);
        return;
      }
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

    const compactBook = matchMedia("(max-width: 768px), (max-height: 599px)");
    // Use the existing single-page card whenever the spread cannot fit.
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
        if (compactBook.matches) {
          mobileChapterIdx = idx;
          chipBtns.forEach((b, i) => b.classList.toggle("is-active", i === idx));
          renderMobileLookbook(idx);
          return;
        }
        const rect = section.getBoundingClientRect();
        const top = rect.top + window.scrollY;
        const span = Math.max(1, section.offsetHeight - window.innerHeight);
        const targetScroll = top + (idx / leaves.length) * span;
        window.scrollTo({ top: targetScroll, behavior: prefersReducedMotion ? "instant" : "smooth" });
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
    new ResizeObserver(() => { measure(); queueTick(); }).observe(document.body);
    compactBook.addEventListener("change", () => {
      lastRenderedP = -1;
      if (compactBook.matches) {
        mobileChapterIdx = clamp(Math.round(p), 0, chipLabels.length - 1);
        renderMobileLookbook(mobileChapterIdx);
        chipBtns.forEach((b, i) => b.classList.toggle("is-active", i === mobileChapterIdx));
      }
      measure();
    });

    function tick() {
      if (compactBook.matches) return;
      const y = window.scrollY;
      const inView = y + window.innerHeight >= secTop - 150 && y <= secTop + section.offsetHeight + 150;
      if (inView) {
        const target = clamp((y - secTop) / secSpan, 0, 1) * leaves.length;
        p += (target - p) * (prefersReducedMotion ? 1 : 0.12);

        if (Math.abs(p - lastRenderedP) > 0.001) {
          lastRenderedP = p;
          const activeChip = clamp(Math.round(p), 0, chipBtns.length - 1);
          chipBtns.forEach((b, i) => b.classList.toggle("is-active", i === activeChip));

          // Center both closed covers as well as the open spread, even after a resize.
          const shift = clamp(p - leaves.length + 1, 0, 1) - clamp(1 - p, 0, 1);
          book.style.transform = `translate3d(${shift * 25}%, 0, 0)`;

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
      if (inView && Math.abs(p - clamp((y - secTop) / secSpan, 0, 1) * leaves.length) > 0.001) queueTick();
    }

    let frame;
    function queueTick() {
      if (frame) return;
      frame = requestAnimationFrame(() => { frame = 0; tick(); });
    }
    window.addEventListener("scroll", queueTick, { passive: true });
    window.addEventListener("resize", queueTick);
    queueTick();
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
      if (["ArrowLeft","ArrowRight"].includes(e.key)) e.preventDefault();
      if (e.key === "ArrowLeft") setPct(pct - 4);
      if (e.key === "ArrowRight") setPct(pct + 4);
    });

    let sweepFrame;
    function sweep(time) {
      if (touched) return;
      setPct(50 + Math.sin(time * 0.0012) * 22);
      sweepFrame = requestAnimationFrame(sweep);
    }
    function syncSweep() {
      cancelAnimationFrame(sweepFrame);
      if (touched) return;
      if (mobileLayout.matches || reducedMotionQuery.matches) setPct(50);
      else sweepFrame = requestAnimationFrame(sweep);
    }
    mobileLayout.addEventListener("change", syncSweep);
    reducedMotionQuery.addEventListener("change", syncSweep);
    syncSweep();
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

    const items = DATA.showroomNights;
    let activeEl = null;

    function appendCard(n, index) {
      const card = document.createElement("article");
      card.className = "night-card";
      if (index >= items.length) card.classList.add("is-loop-copy");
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
    }

    // Move by one sequence and keep enough following cards to fill wide screens.
    items.forEach(appendCard);
    function fitLoop() {
      if (mobileLayout.matches || !items.length) return;
      const step = track.firstElementChild.offsetWidth + parseFloat(getComputedStyle(track).columnGap);
      const required = items.length + Math.ceil(marquee.clientWidth / step) + 1;
      track.style.setProperty("--loop-distance", `${step * items.length}px`);
      for (let i = track.childElementCount; i < required; i++) appendCard(items[i % items.length], i);
    }
    fitLoop();
    new ResizeObserver(fitLoop).observe(marquee);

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

    // Use studio-local calendar days, even when the visitor is abroad.
    const slots = ["11:00", "12:30", "14:00", "16:00", "17:30"];
    const dayFormat = new Intl.DateTimeFormat("en-GB", {
      weekday: "short", day: "numeric", month: "short", timeZone: "UTC",
    });
    function available(day, now) {
      const hours = DATA.hours[new Date(day).getUTCDay()];
      if (!hours) return [];
      return slots.filter(slot => {
        const [h, m] = slot.split(":").map(Number);
        return slot >= hours.open && slot < hours.close && day + (h * 60 + m) * 60000 > now.getTime();
      });
    }
    function refreshTimes() {
      const times = selectedDate ? available(selectedDate, studioNow()) : [];
      if (!times.includes(selectedTime)) {
        selectedTime = "";
        ticketTime.textContent = "Not selected";
        clearPreview();
      }
      timeChips.replaceChildren();
      for (const slot of slots) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "choice-chip";
        btn.textContent = slot;
        btn.disabled = !times.includes(slot);
        btn.classList.toggle("is-selected", selectedTime === slot);
        btn.onclick = () => {
          if (!available(selectedDate, studioNow()).includes(slot)) return refreshTimes();
          timeChips.querySelectorAll("button").forEach(b => b.classList.toggle("is-selected", b === btn));
          selectedTime = slot;
          ticketTime.textContent = slot;
          clearPreview();
        };
        timeChips.appendChild(btn);
      }
    }
    let lastSchedule;
    function refreshDays() {
      const now = studioNow();
      const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
      const key = today + ":" + available(today, now).length;
      if (lastSchedule === key) return;
      lastSchedule = key;
      dateChips.replaceChildren();
      if (selectedDate && !available(selectedDate,now).length) {
        selectedDate = "";
        ticketDate.textContent = "Not selected";
      }
      for (let i = 0; i < 7; i++) {
        const day = today + i * 86400000;
        const label = i ? dayFormat.format(day) : "Today";
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "choice-chip";
        btn.disabled = !available(day, now).length;
        btn.textContent = label + (btn.disabled ? (DATA.hours[new Date(day).getUTCDay()] ? " (Full)" : " (Closed)") : "");
        btn.classList.toggle("is-selected", selectedDate === day);
        if (selectedDate === day) ticketDate.textContent = label;
        btn.onclick = () => {
          dateChips.querySelectorAll("button").forEach(b => b.classList.toggle("is-selected", b === btn));
          selectedDate = day;
          ticketDate.textContent = label;
          selectedTime = "";
          refreshTimes();
        };
        dateChips.appendChild(btn);
      }
      refreshTimes();
    }
    refreshDays();
    setInterval(refreshDays, 30000);
    document.addEventListener("visibilitychange", refreshDays);
    document.getElementById("fittingForm").addEventListener("click", e => {
      if (e.target.closest("button[type=button]")) clearPreview();
    });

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
      refreshDays();
      if (!name || !phone || !selectedDate || !selectedTime || !selectedZone) {
        formError.textContent = "Choose an available day, time and studio room to preview your fitting.";
        formError.removeAttribute("hidden");
        formSuccess.setAttribute("hidden", "");
        return;
      }
      formError.setAttribute("hidden", "");
      stamp.removeAttribute("hidden");
      formSuccess.textContent = "Demo complete. No appointment was booked and no items were reserved.";
      formSuccess.removeAttribute("hidden");
    });
  }

  /* ========================================================================
     MOTIONSITES EDITORIAL CHOREOGRAPHY (Font Gate, Nav Pill, Reveals, Manifesto)
     ======================================================================== */
  function initMotionAndEditorial() {
    // 1. Font-ready entrance gate with fail-safe timeout
    const markFontsReady = () => document.documentElement.classList.add("fonts-ready");
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(markFontsReady);
    }
    setTimeout(markFontsReady, 1200);

    // 2. Orvante sliding segmented nav pill
    const nav = document.getElementById("mainNav");
    const slider = document.getElementById("navPillSlider");
    if (nav && slider) {
      const links = Array.from(nav.querySelectorAll("a"));
      let activeLink = links.find((a) => a.classList.contains("is-active")) || links[0];

      function moveSlider(target) {
        if (!target || !target.offsetWidth) return;
        slider.style.width = `${target.offsetWidth}px`;
        slider.style.transform = `translateX(${target.offsetLeft}px)`;
        slider.style.opacity = "1";
      }

      links.forEach((link) => {
        link.addEventListener("mouseenter", () => moveSlider(link));
        link.addEventListener("focus", () => moveSlider(link));
        link.addEventListener("click", () => {
          links.forEach((l) => l.classList.remove("is-active"));
          link.classList.add("is-active");
          activeLink = link;
          moveSlider(activeLink);
        });
      });

      nav.addEventListener("mouseleave", () => moveSlider(activeLink));
      window.addEventListener("resize", () => moveSlider(activeLink));

      // Keep active nav link synced with scroll position
      const sectionLinks = links
        .map((link) => {
          const id = link.getAttribute("href")?.slice(1);
          return { link, section: id ? document.getElementById(id) : null };
        })
        .filter((item) => item.section);

      const navIO = new IntersectionObserver(
        () => {
          let current = sectionLinks[0];
          for (const item of sectionLinks) {
            const rect = item.section.getBoundingClientRect();
            if (rect.top <= 160 && rect.bottom > 160) {
              current = item;
              break;
            }
          }
          if (current && current.link !== activeLink) {
            links.forEach((l) => l.classList.remove("is-active"));
            current.link.classList.add("is-active");
            activeLink = current.link;
            if (!nav.matches(":hover")) moveSlider(activeLink);
          }
        },
        { rootMargin: "-140px 0px -40% 0px" }
      );
      sectionLinks.forEach(({ section }) => navIO.observe(section));

      requestAnimationFrame(() => moveSlider(activeLink));
    }

    // 3. Viewport-triggered staggered reveals (eagerly reveal anything visible or above fold)
    const revealEls = Array.from(document.querySelectorAll("[data-reveal]"));
    if (revealEls.length) {
      const checkReveals = () => {
        revealEls.forEach((el) => {
          if (el.classList.contains("is-in")) return;
          const r = el.getBoundingClientRect();
          if (r.top <= window.innerHeight + 60) el.classList.add("is-in");
        });
      };
      const revealIO = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              entry.target.classList.add("is-in");
              revealIO.unobserve(entry.target);
            }
          });
        },
        { threshold: 0.02, rootMargin: "0px 0px 60px 0px" }
      );
      revealEls.forEach((el) => revealIO.observe(el));
      window.addEventListener("scroll", checkReveals, { passive: true });
      requestAnimationFrame(() => setTimeout(checkReveals, 50));
    }

    // 4. Orvante scroll-linked word-fill manifesto
    const manifesto = document.getElementById("manifestoStatement");
    if (manifesto) {
      const rawText = manifesto.textContent.trim().replace(/\s+/g, " ");
      const words = rawText.split(" ");
      manifesto.textContent = "";
      const spans = words.map((word, idx) => {
        const span = document.createElement("span");
        span.className = "m-word";
        span.textContent = word;
        manifesto.appendChild(span);
        if (idx < words.length - 1) manifesto.appendChild(document.createTextNode(" "));
        return span;
      });

      let mRaf = null;
      function updateManifesto() {
        mRaf = null;
        if (prefersReducedMotion) {
          spans.forEach((s) => s.style.setProperty("--wp", "1"));
          return;
        }
        const rect = manifesto.getBoundingClientRect();
        const vh = window.innerHeight || 900;
        const progress = clamp((vh * 0.84 - rect.top) / (vh * 0.56 + rect.height * 0.45), 0, 1);
        const total = spans.length;
        spans.forEach((s, i) => {
          const start = (i / total) * 0.88;
          const p = clamp((progress - start) / 0.14, 0, 1);
          s.style.setProperty("--wp", p.toFixed(3));
        });
      }

      window.addEventListener(
        "scroll",
        () => {
          if (mRaf === null) mRaf = requestAnimationFrame(updateManifesto);
        },
        { passive: true }
      );
      window.addEventListener("resize", updateManifesto);
      updateManifesto();
    }

    // 5. Make hero offer card interactive (opens Monsoon Rain Kit quick-view)
    const offerCard = document.getElementById("heroOfferCard");
    const rainKit = DATA.capsuleSets?.[0];
    if (offerCard && rainKit) {
      offerCard.setAttribute("role", "button");
      offerCard.setAttribute("tabindex", "0");
      const openRainKit = () => {
        const parts = rainKit.productIds.map((id) => DATA.signatureGarments.find((g) => g.id === id));
        openProductSheet({
          ...rainKit,
          parts,
          name: rainKit.title,
          category: "Outfit set",
          weight: parts.length + " pieces",
          color: rainKit.tag,
          description: rainKit.items,
          details: [],
          stock: parts.some((g) => g.stock === "Low Stock") ? "Low Stock" : "In Stock",
        });
      };
      offerCard.addEventListener("click", openRainKit);
      offerCard.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          openRainKit();
        }
      });
    }
  }

  /* ========================================================================
     BOOT
     ======================================================================== */
  initHeader();
  initHero();
  initCatalogue();
  initBottomSheetsAndNav();
  initCapsuleSets();
  initStudioStrips();
  initTextileReel();
  initOffers();
  initLookbook();
  initCompareWipe();
  initShowroom();
  initFittingForm();
  initMotionAndEditorial();
})();
