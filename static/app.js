/* =====================================================================
   Traval Go — Cloud-Based Travel Booking Platform (Frontend App Logic)
   Connects to the live Python + SQLite REST API when served over HTTP,
   and gracefully falls back to data.js + localStorage when opened via file://
   ===================================================================== */

(function () {
  'use strict';

  const DATA = window.TRAVAL_DATA;

  const STORAGE_KEYS = {
    bookings: 'travalgo_bookings_v1',
    wishlist: 'travalgo_wishlist_v1',
    user: 'travalgo_user_v1',
    token: 'travalgo_token_v1',
    clientId: 'travalgo_client_id_v1',
    theme: 'travalgo_theme_v1',
    currency: 'travalgo_currency_v1'
  };

  // Safe localStorage wrapper (used for preferences + offline fallback)
  const cloudStore = {
    get(key, fallback) {
      try {
        const raw = localStorage.getItem(key);
        return raw ? JSON.parse(raw) : fallback;
      } catch {
        return fallback;
      }
    },
    set(key, value) {
      try {
        localStorage.setItem(key, JSON.stringify(value));
      } catch {
        /* ignore storage quota errors */
      }
      pulseCloudSync();
    }
  };

  function getOrCreateClientId() {
    let id = cloudStore.get(STORAGE_KEYS.clientId, null);
    if (!id) {
      id = 'c_' + Math.random().toString(36).slice(2, 12) + Date.now().toString(36);
      try { localStorage.setItem(STORAGE_KEYS.clientId, JSON.stringify(id)); } catch {}
    }
    return id;
  }

  // Application State
  const state = {
    apiLive: false,
    apiRegion: 'local',
    token: cloudStore.get(STORAGE_KEYS.token, null),
    clientId: getOrCreateClientId(),
    tab: 'packages',
    category: 'all',
    searchQuery: '',
    maxPriceUSD: 2500,
    sortBy: 'recommended',
    adults: 2,
    children: 0,
    cabin: 'Economy',
    currency: cloudStore.get(STORAGE_KEYS.currency, 'USD'),
    theme: cloudStore.get(STORAGE_KEYS.theme, 'light'),
    wishlist: cloudStore.get(STORAGE_KEYS.wishlist, []),
    bookings: cloudStore.get(STORAGE_KEYS.bookings, []),
    user: cloudStore.get(STORAGE_KEYS.user, null),
    authMode: 'signin',
    tripFilter: 'all',
    checkout: null,
    pendingSeatItem: null,
    selectedSeats: []
  };

  // REST API helper
  async function apiRequest(path, options = {}) {
    const headers = {
      'Content-Type': 'application/json',
      'X-Client-Id': state.clientId,
      ...(options.headers || {})
    };
    if (state.token) {
      headers.Authorization = `Bearer ${state.token}`;
    }
    const res = await fetch(path, { ...options, headers });
    let data = {};
    try {
      data = await res.json();
    } catch {
      /* empty body */
    }
    if (!res.ok) {
      const err = new Error(data.error || `Request failed (${res.status})`);
      err.status = res.status;
      throw err;
    }
    return data;
  }

  async function bootstrapCloudApi() {
    if (window.location.protocol === 'file:') return;
    try {
      const health = await apiRequest('/api/health');
      if (health.status !== 'ok') return;

      state.apiLive = true;
      state.apiRegion = health.region || 'cloud';
      setCloudStatusText(`API Live · ${state.apiRegion}`);

      const catalog = await apiRequest('/api/catalog');
      if (catalog.currencies) DATA.currencies = catalog.currencies;
      if (Array.isArray(catalog.destinations)) DATA.destinations = catalog.destinations;
      if (Array.isArray(catalog.coupons)) DATA.coupons = catalog.coupons;
      if (Array.isArray(catalog.addons)) DATA.addons = catalog.addons;
      if (Array.isArray(catalog.reviews)) DATA.reviews = catalog.reviews;

      // Verify existing bearer session token if stored
      if (state.token) {
        try {
          const me = await apiRequest('/api/auth/me');
          state.user = me.user;
          cloudStore.set(STORAGE_KEYS.user, state.user);
        } catch {
          state.token = null;
          state.user = null;
          cloudStore.set(STORAGE_KEYS.token, null);
          cloudStore.set(STORAGE_KEYS.user, null);
        }
      }

      // Sync wishlist & bookings from SQLite cloud DB
      const [wishRes, bookRes] = await Promise.all([
        apiRequest('/api/wishlist'),
        apiRequest('/api/bookings')
      ]);
      state.wishlist = wishRes.items || [];
      state.bookings = bookRes.bookings || [];
      cloudStore.set(STORAGE_KEYS.wishlist, state.wishlist);
      cloudStore.set(STORAGE_KEYS.bookings, state.bookings);

      updateBadges();
      renderDestinations();
      renderDeals();
      renderReviews();
    } catch {
      // Backend server not reachable — stay in local offline demo mode seamlessly
      state.apiLive = false;
      setCloudStatusText('Local Demo');
    }
  }

  // DOM helpers
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  function escapeHTML(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatMoney(amountUSD) {
    const cur = DATA.currencies[state.currency] || DATA.currencies.USD;
    const converted = Math.round(amountUSD * cur.rate);
    return `${cur.symbol}${converted.toLocaleString('en-US')}`;
  }

  function setCloudStatusText(text) {
    const pill = $('#cloudStatus');
    const label = pill ? $('.cloud-label', pill) : null;
    if (label) label.textContent = text;
  }

  function pulseCloudSync() {
    const pill = $('#cloudStatus');
    const label = pill ? $('.cloud-label', pill) : null;
    if (!pill) return;
    pill.classList.add('syncing');
    if (label) label.textContent = 'Syncing…';
    clearTimeout(pulseCloudSync._t);
    pulseCloudSync._t = setTimeout(() => {
      pill.classList.remove('syncing');
      if (label) {
        label.textContent = state.apiLive ? `API Live · ${state.apiRegion}` : 'Cloud Synced';
      }
    }, 550);
  }

  function toast(message, type = 'info') {
    const container = $('#toastContainer');
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.textContent = message;
    container.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transform = 'translateY(8px)';
      el.style.transition = 'all 0.2s ease';
      setTimeout(() => el.remove(), 220);
    }, 3200);
  }

  function generatePNR() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = 'TG';
    for (let i = 0; i < 6; i++) {
      code += chars[Math.floor(Math.random() * chars.length)];
    }
    return code;
  }

  function buildQRSvg(seedStr) {
    let hash = 0;
    for (let i = 0; i < seedStr.length; i++) {
      hash = ((hash << 5) - hash + seedStr.charCodeAt(i)) | 0;
    }
    const size = 9;
    let rects = '';
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        const isCorner = (r < 3 && c < 3) || (r < 3 && c >= size - 3) || (r >= size - 3 && c < 3);
        const bit = isCorner
          ? !((r === 1 && c === 1) || (r === 1 && c === size - 2) || (r === size - 2 && c === 1))
          : ((Math.abs(hash + r * 31 + c * 17 + r * c * 7) % 3) === 0);
        if (bit) {
          rects += `<rect x="${c * 8 + 4}" y="${r * 8 + 4}" width="6.5" height="6.5" rx="1" fill="currentColor" />`;
        }
      }
    }
    return `<svg viewBox="0 0 80 80" width="76" height="76" aria-label="Boarding QR Code" style="color: var(--text)">${rects}</svg>`;
  }

  // ==================== THEME & CURRENCY ====================
  function applyTheme() {
    document.documentElement.setAttribute('data-theme', state.theme);
  }

  function initDates() {
    const today = new Date();
    const dep = new Date(today);
    dep.setDate(dep.getDate() + 14);
    const ret = new Date(dep);
    ret.setDate(ret.getDate() + 4);
    const fmt = (d) => d.toISOString().split('T')[0];
    $('#departDate').value = fmt(dep);
    $('#departDate').min = fmt(today);
    $('#returnDate').value = fmt(ret);
    $('#returnDate').min = fmt(dep);
  }

  // ==================== RENDERERS ====================
  function updateBadges() {
    const wishBadge = $('#wishlistCount');
    wishBadge.textContent = state.wishlist.length;
    wishBadge.setAttribute('data-zero', state.wishlist.length === 0 ? 'true' : 'false');

    const activeTrips = state.bookings.filter((b) => b.status === 'confirmed').length;
    const tripsBadge = $('#tripsCount');
    tripsBadge.textContent = activeTrips;
    tripsBadge.setAttribute('data-zero', activeTrips === 0 ? 'true' : 'false');

    const authBtn = $('#authBtn');
    if (state.user) {
      const firstName = state.user.name.split(' ')[0];
      authBtn.textContent = `${firstName} · Sign Out`;
      authBtn.classList.remove('btn-primary');
      authBtn.classList.add('btn-outline');
    } else {
      authBtn.textContent = 'Sign In';
      authBtn.classList.add('btn-primary');
      authBtn.classList.remove('btn-outline');
    }
  }

  function updateTravelersUI() {
    const total = state.adults + state.children;
    const guestLabel = total === 1 ? '1 Guest' : `${total} Guests`;
    $('#adultsCount').textContent = state.adults;
    $('#childrenCount').textContent = state.children;
    $('#travelersSummary').textContent = `${guestLabel} · ${state.cabin}`;
  }

  function getFilteredDestinations() {
    const q = state.searchQuery.trim().toLowerCase();
    let list = DATA.destinations.filter((d) => {
      const catOk = state.category === 'all' || d.category.includes(state.category);
      const priceOk = d.priceUSD <= state.maxPriceUSD;
      const queryOk =
        !q ||
        d.name.toLowerCase().includes(q) ||
        d.location.toLowerCase().includes(q) ||
        d.country.toLowerCase().includes(q) ||
        d.description.toLowerCase().includes(q) ||
        d.category.some((c) => c.includes(q));
      return catOk && priceOk && queryOk;
    });

    if (state.sortBy === 'price-asc') list.sort((a, b) => a.priceUSD - b.priceUSD);
    if (state.sortBy === 'price-desc') list.sort((a, b) => b.priceUSD - a.priceUSD);
    if (state.sortBy === 'rating-desc') list.sort((a, b) => b.rating - a.rating || b.reviews - a.reviews);
    return list;
  }

  function renderDestinations() {
    const grid = $('#destinationsGrid');
    const items = getFilteredDestinations();
    const isFiltered = state.category !== 'all' || state.searchQuery.trim() !== '' || state.maxPriceUSD < 2500;
    $('#resetFiltersBtn').hidden = !isFiltered;
    $('#maxPriceLabel').textContent = formatMoney(state.maxPriceUSD);

    $('#resultsCountText').textContent = state.searchQuery.trim()
      ? `Showing ${items.length} result${items.length === 1 ? '' : 's'} for "${state.searchQuery.trim()}"`
      : `Showing ${items.length} destination${items.length === 1 ? '' : 's'}`;

    if (items.length === 0) {
      grid.innerHTML = `
        <div class="empty-state" style="grid-column: 1 / -1;">
          <strong>No destinations match your filters</strong>
          <p>Try widening your budget slider or clearing your search query.</p>
        </div>`;
      return;
    }

    grid.innerHTML = items.map((d) => {
      const saved = state.wishlist.includes(d.id);
      return `
        <article class="dest-card">
          <div class="dest-media">
            <img src="${escapeHTML(d.image)}" alt="${escapeHTML(d.location)}" loading="lazy" />
            <span class="card-tag">${escapeHTML(d.tag)}</span>
            <button
              class="wish-btn ${saved ? 'saved' : ''}"
              type="button"
              data-toggle-wish="${escapeHTML(d.id)}"
              aria-label="${saved ? 'Remove from saved' : 'Save destination'}"
              title="${saved ? 'Saved' : 'Save to wishlist'}"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/>
              </svg>
            </button>
          </div>
          <div class="dest-body">
            <div class="dest-top">
              <div>
                <h3>${escapeHTML(d.name)}</h3>
                <span class="dest-location">${escapeHTML(d.location)} · ${escapeHTML(d.duration)}</span>
              </div>
              <span class="rating-pill">★ ${d.rating.toFixed(1)}</span>
            </div>
            <p class="dest-desc">${escapeHTML(d.description)}</p>
            <div class="dest-meta-chips">
              ${d.amenities.slice(0, 3).map((a) => `<span class="meta-chip">${escapeHTML(a)}</span>`).join('')}
            </div>
            <div class="dest-footer">
              <div class="price-block">
                <small>From / guest</small>
                <strong>${formatMoney(d.priceUSD)}</strong>
              </div>
              <div class="card-actions">
                <button class="btn btn-outline btn-sm" type="button" data-open-detail="${escapeHTML(d.id)}">Details</button>
                <button class="btn btn-primary btn-sm" type="button" data-book-dest="${escapeHTML(d.id)}">Book</button>
              </div>
            </div>
          </div>
        </article>`;
    }).join('');
  }

  function renderDeals() {
    $('#dealsGrid').innerHTML = DATA.coupons.map((c) => `
      <div class="deal-card ${escapeHTML(c.theme)}">
        <span class="deal-badge">${escapeHTML(c.badge)}</span>
        <h3>${escapeHTML(c.title)}</h3>
        <p>${escapeHTML(c.description)}</p>
        <div class="coupon-row">
          <span class="coupon-code">${escapeHTML(c.code)}</span>
          <button class="copy-coupon-btn" type="button" data-copy-coupon="${escapeHTML(c.code)}">Copy Code</button>
        </div>
      </div>
    `).join('');
  }

  function renderReviews() {
    $('#reviewsGrid').innerHTML = DATA.reviews.map((r) => `
      <div class="review-card">
        <div class="stars" aria-label="5 out of 5 stars">★★★★★</div>
        <p>"${escapeHTML(r.text)}"</p>
        <div class="reviewer">
          <span class="avatar" aria-hidden="true">${escapeHTML(r.initials)}</span>
          <div>
            <strong>${escapeHTML(r.name)}</strong>
            <small>${escapeHTML(r.role)}</small>
          </div>
        </div>
      </div>
    `).join('');
  }

  async function renderLiveResults(mode, origin, dest) {
    const sec = $('#liveResultsSection');
    let items = [];
    if (state.apiLive) {
      try {
        const params = new URLSearchParams({ mode, origin, dest, cabin: state.cabin });
        const res = await apiRequest(`/api/search?${params.toString()}`);
        items = res.results || [];
      } catch {
        items = DATA.generateLiveResults(mode, { origin, dest, cabin: state.cabin });
      }
    } else {
      items = DATA.generateLiveResults(mode, { origin, dest, cabin: state.cabin });
    }

    const modeTitle = ({ flights: 'Available Flights', hotels: 'Available Hotels', transfers: 'Available Transfers', buses: 'Available Buses', trains: 'Available Trains' })[mode] || 'Available Travel Options';
    $('#liveResultsKicker').textContent = `Live Cloud ${mode.charAt(0).toUpperCase() + mode.slice(1)} Engine`;
    $('#liveResultsTitle').textContent = modeTitle;
    $('#liveResultsSubtitle').textContent = `${mode === 'hotels' ? (dest || 'Top Destinations') : `${origin || 'BLR'} → ${dest || 'Santorini, Greece'}`} · ${$('#departDate').value} · ${state.adults + state.children} guest(s) · ${state.cabin}`;

    state._lastLiveItems = items;
    $('#hotelFilterBar').hidden = mode !== 'hotels';
    if (mode === 'hotels') {
      const maxPrice = Number($('#hotelMaxPrice').value) || Infinity;
      const minRating = Number($('#hotelMinRating').value) || 0;
      items = items.filter((item) => {
        const ratingMatch = String(item.midTop || '').match(/[0-9]+(?:\.[0-9]+)?/);
        const rating = ratingMatch ? Number(ratingMatch[0]) : 0;
        return Number(item.priceUSD) <= maxPrice && rating >= minRating;
      });
    }

    $('#liveResultsList').innerHTML = items.map((item) => `
      <div class="live-card">
        <div class="airline-info">
          <div class="carrier-badge">${escapeHTML(item.badge)}</div>
          <div>
            <strong>${escapeHTML(item.title)}</strong>
            <div class="muted" style="font-size:0.82rem;">${escapeHTML(item.subtitle)}</div>
          </div>
        </div>
        <div class="route-timeline">
          <div>
            <strong>${escapeHTML(item.leftTime)}</strong>
            <small>${escapeHTML(item.leftCode)}</small>
          </div>
          <div class="route-line">
            <span>${escapeHTML(item.midTop)}</span>
            <span class="bar"></span>
            <span>${escapeHTML(item.midBottom)}</span>
          </div>
          <div>
            <strong>${escapeHTML(item.rightTime)}</strong>
            <small>${escapeHTML(item.rightCode)}</small>
          </div>
        </div>
        <div class="live-price">
          <strong>${formatMoney(item.priceUSD)}</strong>
          <small>${escapeHTML(item.perLabel)}</small>
        </div>
        <button class="btn btn-primary btn-sm" type="button" data-book-live="${escapeHTML(item.id)}">${['Bus','Train'].includes(item.type) ? 'Choose seats' : 'Select &amp; Book'}</button>
      </div>
    `).join('');

    sec.hidden = false;
    sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  // ==================== MODALS & DRAWERS ====================
  function openModal(id) {
    $(`#${id}`).hidden = false;
    document.body.style.overflow = 'hidden';
  }

  function closeModal(id) {
    $(`#${id}`).hidden = true;
    if ($$('.modal-backdrop:not([hidden]), .drawer-backdrop:not([hidden])').length === 0) {
      document.body.style.overflow = '';
    }
  }

  function openDestinationDetail(destId) {
    const d = DATA.destinations.find((x) => x.id === destId);
    if (!d) return;
    const saved = state.wishlist.includes(d.id);
    $('#detailModalBody').innerHTML = `
      <div class="detail-grid">
        <div>
          <img src="${escapeHTML(d.image)}" alt="${escapeHTML(d.location)}" class="detail-img" />
          <div class="dest-meta-chips" style="margin-top:0.85rem;">
            ${d.amenities.map((a) => `<span class="meta-chip">${escapeHTML(a)}</span>`).join('')}
          </div>
        </div>
        <div>
          <span class="section-kicker">${escapeHTML(d.tag)} · ${escapeHTML(d.duration)}</span>
          <h2 id="detailTitle" style="font-size:1.65rem;margin-bottom:0.25rem;">${escapeHTML(d.name)}</h2>
          <p class="muted" style="margin-bottom:0.75rem;">${escapeHTML(d.location)} · ★ ${d.rating.toFixed(1)} (${d.reviews} reviews)</p>
          <p style="font-size:0.92rem;">${escapeHTML(d.description)}</p>
          <div class="detail-highlights">
            ${d.highlights.map((h) => `<div style="font-size:0.87rem;">✓ ${escapeHTML(h)}</div>`).join('')}
          </div>
          <div class="dest-footer" style="margin-top:1rem;">
            <div class="price-block">
              <small>Starting price / guest</small>
              <strong>${formatMoney(d.priceUSD)}</strong>
            </div>
            <div class="card-actions">
              <button class="btn btn-outline btn-sm" type="button" data-toggle-wish="${escapeHTML(d.id)}">${saved ? '♥ Saved' : '♡ Save'}</button>
              <button class="btn btn-primary btn-sm" type="button" data-book-dest="${escapeHTML(d.id)}">Book Now</button>
            </div>
          </div>
        </div>
      </div>
      <div class="itinerary-list">
        <h3 style="font-size:1.05rem;margin-top:0.4rem;">Sample Cloud Itinerary</h3>
        ${d.itinerary.map((it) => `
          <div class="itinerary-item">
            <span class="day-badge">${escapeHTML(it.day)}</span>
            <span>${escapeHTML(it.text)}</span>
          </div>
        `).join('')}
      </div>
    `;
    openModal('detailModal');
  }

  // ==================== CHECKOUT WORKFLOW ====================
  function startCheckout(item) {
    closeModal('detailModal');
    closeModal('wishlistDrawer');
    const guests = state.adults + state.children;
    state.checkout = {
      step: 1,
      item,
      guests,
      cabin: item.cabin || state.cabin,
      departDate: $('#departDate').value || '2026-12-28',
      returnDate: $('#returnDate').value || '2027-01-01',
      travelerName: state.user ? state.user.name : '',
      travelerEmail: state.user ? state.user.email : '',
      travelerPhone: '',
      specialRequests: '',
      addons: [],
      coupon: null,
      paymentMethod: 'card'
    };
    renderCheckout();
    openModal('bookingModal');
  }

  function calculateTotals() {
    const c = state.checkout;
    const base = c.item.basePriceUSD * c.guests;
    const addonsTotal = c.addons.reduce((sum, id) => {
      const a = DATA.addons.find((x) => x.id === id);
      return sum + (a ? a.priceUSD : 0);
    }, 0);
    const subtotal = base + addonsTotal;
    const discount = c.coupon ? Math.round((subtotal * c.coupon.discountPercent) / 100) : 0;
    const taxes = Math.round((subtotal - discount) * 0.08);
    const total = Math.max(0, subtotal - discount + taxes);
    return { base, addonsTotal, discount, taxes, total };
  }

  function updateStepIndicators(step) {
    $$('#stepIndicators .step-pill').forEach((pill) => {
      const n = Number(pill.getAttribute('data-step-ind'));
      pill.classList.toggle('active', n === step);
      pill.classList.toggle('done', n < step);
    });
  }

  function renderSummaryBox(showCoupon = true) {
    const c = state.checkout;
    const t = calculateTotals();
    return `
      <div class="summary-box">
        <h3>Fare Summary</h3>
        <div class="summary-line">
          <strong>${escapeHTML(c.item.title)}</strong>
          <span>${escapeHTML(c.item.type)}</span>
        </div>
        <div class="summary-line">
          <span>${escapeHTML(c.departDate)}</span>
          <span>${c.guests} guest${c.guests === 1 ? '' : 's'}</span>
        </div>
        <hr style="border:none;border-top:1px solid var(--border);margin:0.5rem 0;" />
        <div class="summary-line">
          <span>Base (${formatMoney(c.item.basePriceUSD)} × ${c.guests})</span>
          <span>${formatMoney(t.base)}</span>
        </div>
        ${t.addonsTotal > 0 ? `<div class="summary-line"><span>Add-ons</span><span>${formatMoney(t.addonsTotal)}</span></div>` : ''}
        ${t.discount > 0 ? `<div class="summary-line discount"><span>Promo (${escapeHTML(c.coupon.code)} −${c.coupon.discountPercent}%)</span><span>−${formatMoney(t.discount)}</span></div>` : ''}
        <div class="summary-line">
          <span>Taxes &amp; cloud fees (8%)</span>
          <span>${formatMoney(t.taxes)}</span>
        </div>
        ${showCoupon ? `
          <div class="coupon-input-row">
            <input type="text" id="checkoutCouponInput" placeholder="Promo (e.g. TRAVAL20)" value="${c.coupon ? escapeHTML(c.coupon.code) : ''}" />
            <button type="button" class="btn btn-outline btn-sm" id="applyCouponBtn">Apply</button>
          </div>
        ` : ''}
        <div class="summary-line total">
          <span>Total</span>
          <span>${formatMoney(t.total)}</span>
        </div>
      </div>
    `;
  }

  function renderCheckout() {
    const c = state.checkout;
    const body = $('#bookingModalBody');
    updateStepIndicators(c.step);

    if (c.step === 1) {
      body.innerHTML = `
        <div class="checkout-grid">
          <form id="checkoutStep1Form" class="stack-form">
            <div class="form-row-2">
              <div class="form-group">
                <label for="coName">Lead Traveler Full Name</label>
                <input id="coName" type="text" required placeholder="Aarav Sharma" value="${escapeHTML(c.travelerName)}" />
              </div>
              <div class="form-group">
                <label for="coEmail">Email (for E-Ticket)</label>
                <input id="coEmail" type="email" required placeholder="you@example.com" value="${escapeHTML(c.travelerEmail)}" />
              </div>
            </div>
            <div class="form-row-2">
              <div class="form-group">
                <label for="coPhone">Mobile Number</label>
                <input id="coPhone" type="tel" required placeholder="+91 98765 43210" value="${escapeHTML(c.travelerPhone)}" />
              </div>
              <div class="form-group">
                <label for="coGuests">Travelers</label>
                <input id="coGuests" type="number" min="1" max="12" value="${c.guests}" required />
              </div>
            </div>
            <div class="form-group">
              <label>Optional Cloud Add-Ons</label>
              <div class="addon-list">
                ${DATA.addons.map((a) => `
                  <label class="addon-item">
                    <span style="display:flex;align-items:center;gap:0.55rem;">
                      <input type="checkbox" data-addon="${a.id}" ${c.addons.includes(a.id) ? 'checked' : ''} />
                      <span><strong>${escapeHTML(a.name)}</strong><br/><small class="muted">${escapeHTML(a.desc)}</small></span>
                    </span>
                    <strong>+${formatMoney(a.priceUSD)}</strong>
                  </label>
                `).join('')}
              </div>
            </div>
            <div class="form-group">
              <label for="coReq">Special Requests (optional)</label>
              <textarea id="coReq" rows="2" placeholder="Window seat, vegetarian meal, late check-in...">${escapeHTML(c.specialRequests)}</textarea>
            </div>
            <button type="submit" class="btn btn-primary full-width">Continue to Payment →</button>
          </form>
          ${renderSummaryBox(true)}
        </div>
      `;
    } else if (c.step === 2) {
      body.innerHTML = `
        <div class="checkout-grid">
          <form id="checkoutStep2Form" class="stack-form">
            <div>
              <label style="font-size:0.82rem;font-weight:600;display:block;margin-bottom:0.45rem;">Select Payment Method (Demo)</label>
              <div class="payment-methods">
                <button type="button" class="pay-method ${c.paymentMethod === 'card' ? 'active' : ''}" data-pay="card">Card</button>
                <button type="button" class="pay-method ${c.paymentMethod === 'upi' ? 'active' : ''}" data-pay="upi">UPI</button>
                <button type="button" class="pay-method ${c.paymentMethod === 'wallet' ? 'active' : ''}" data-pay="wallet">Cloud Wallet</button>
              </div>
            </div>
            ${c.paymentMethod === 'card' ? `
              <div class="form-group">
                <label for="cardNum">Card Number</label>
                <input id="cardNum" type="text" inputmode="numeric" maxlength="19" placeholder="4532 •••• •••• 8910" value="4532 1190 4421 8910" required />
              </div>
              <div class="form-row-2">
                <div class="form-group">
                  <label for="cardExp">Expiry</label>
                  <input id="cardExp" type="text" placeholder="MM/YY" value="09/29" required />
                </div>
                <div class="form-group">
                  <label for="cardCvv">CVV</label>
                  <input id="cardCvv" type="password" maxlength="4" value="123" required />
                </div>
              </div>
            ` : c.paymentMethod === 'upi' ? `
              <div class="form-group">
                <label for="upiId">UPI ID</label>
                <input id="upiId" type="text" placeholder="name@upi" value="traveler@okaxis" required />
              </div>
            ` : `
              <div class="drawer-card">
                <strong>Traval Go Cloud Wallet</strong>
                <small class="muted">Demo instant balance ready · Zero gateway fees</small>
              </div>
            `}
            <p class="form-hint">${state.apiLive ? 'Totals are verified server-side and stored in SQLite.' : 'Simulated checkout only — no real payment is charged.'}</p>
            <div style="display:flex;gap:0.65rem;">
              <button type="button" class="btn btn-outline" id="backToStep1Btn">← Back</button>
              <button type="submit" class="btn btn-primary" style="flex:1;" id="confirmPayBtn">Confirm &amp; Pay ${formatMoney(calculateTotals().total)}</button>
            </div>
          </form>
          ${renderSummaryBox(false)}
        </div>
      `;
    } else if (c.step === 3 && c.confirmedBooking) {
      const b = c.confirmedBooking;
      body.innerHTML = `
        <div style="text-align:center;margin-bottom:1.1rem;">
          <span class="status-badge confirmed" style="font-size:0.84rem;padding:0.35rem 0.9rem;">✓ Cloud Booking Confirmed</span>
          <p class="muted" style="margin-top:0.5rem;">Your digital e-ticket is synced to <strong>My Trips</strong> and ready to print.</p>
        </div>
        ${renderTicketMarkup(b)}
        <div style="display:flex;gap:0.65rem;justify-content:center;flex-wrap:wrap;margin-top:1.15rem;">
          <button type="button" class="btn btn-outline" data-view-ticket="${escapeHTML(b.pnr)}">Print / View E-Ticket</button>
          <button type="button" class="btn btn-primary" id="finishBookingBtn">Done &amp; Open My Trips</button>
        </div>
      `;
    }
  }

  function renderTicketMarkup(b) {
    return `
      <div class="ticket-card">
        <div class="ticket-top">
          <div>
            <small style="opacity:0.85;">Traval Go Digital E-Ticket</small>
            <h3 style="margin-top:0.15rem;">${escapeHTML(b.title)}</h3>
          </div>
          <div style="text-align:right;">
            <small style="opacity:0.85;">PNR Reference</small>
            <div class="ticket-pnr">${escapeHTML(b.pnr)}</div>
          </div>
        </div>
        <div class="ticket-body">
          <div class="ticket-grid">
            <div class="ticket-field"><small>Lead Traveler</small><strong>${escapeHTML(b.travelerName)}</strong></div>
            <div class="ticket-field"><small>Booking Type</small><strong>${escapeHTML(b.type)}</strong></div>
            <div class="ticket-field"><small>Destination / Route</small><strong>${escapeHTML(b.location)}</strong></div>
            <div class="ticket-field"><small>Travel Date</small><strong>${escapeHTML(b.departDate)}</strong></div>
            <div class="ticket-field"><small>Guests</small><strong>${b.guests} guest${b.guests === 1 ? '' : 's'}</strong></div>
            <div class="ticket-field"><small>Total Paid</small><strong>${formatMoney(b.totalUSD)}</strong></div>
          </div>
          <div class="ticket-qr-row">
            <div>
              <span class="status-badge ${b.status}">${b.status === 'confirmed' ? '● Confirmed' : '● Cancelled'}</span>
              <div class="muted" style="font-size:0.78rem;margin-top:0.35rem;">Booked on ${escapeHTML(b.bookedAt)}<br/>Issued via Traval Go Cloud Sync</div>
            </div>
            ${buildQRSvg(b.pnr + b.travelerEmail)}
          </div>
        </div>
      </div>
    `;
  }

  function openTicketModal(pnr) {
    const b = state.bookings.find((x) => x.pnr === pnr);
    if (!b) return;
    $('#ticketModalBody').innerHTML = `
      ${renderTicketMarkup(b)}
      <div class="no-print" style="display:flex;gap:0.65rem;justify-content:flex-end;margin-top:1.1rem;">
        <button class="btn btn-outline btn-sm" type="button" data-close-modal="ticketModal">Close</button>
        <button class="btn btn-primary btn-sm" type="button" id="printTicketBtn">Print / Save PDF</button>
      </div>
    `;
    openModal('ticketModal');
  }

  // ==================== DRAWERS ====================
  function renderTripsDrawer() {
    const body = $('#tripsDrawerBody');
    const filtered = state.bookings.filter((b) => state.tripFilter === 'all' || b.status === state.tripFilter);
    if (filtered.length === 0) {
      body.innerHTML = `
        <div class="empty-state">
          <strong>No trips found</strong>
          <p>${state.tripFilter === 'all' ? 'Book a flight, hotel, or package and your e-ticket will sync here instantly.' : 'No trips in this category yet.'}</p>
        </div>`;
      return;
    }

    body.innerHTML = filtered.map((b) => `
      <div class="drawer-card">
        <div class="drawer-card-top">
          <div>
            <strong>${escapeHTML(b.title)}</strong>
            <div class="muted" style="font-size:0.8rem;">${escapeHTML(b.location)} · ${escapeHTML(b.departDate)}</div>
          </div>
          <span class="status-badge ${b.status}">${b.status === 'confirmed' ? 'Confirmed' : 'Cancelled'}</span>
        </div>
        <div style="display:flex;justify-content:space-between;font-size:0.84rem;">
          <span>PNR: <strong>${escapeHTML(b.pnr)}</strong> · ${b.guests} guest(s)</span>
          <strong>${formatMoney(b.totalUSD)}</strong>
        </div>
        <div style="display:flex;gap:0.5rem;">
          <button class="btn btn-outline btn-sm" type="button" data-view-ticket="${escapeHTML(b.pnr)}">E-Ticket</button>
          ${b.status === 'confirmed' ? `<button class="btn btn-danger btn-sm" type="button" data-cancel-trip="${escapeHTML(b.pnr)}">Cancel</button>` : ''}
        </div>
      </div>
    `).join('');
  }

  function renderWishlistDrawer() {
    const body = $('#wishlistDrawerBody');
    const savedItems = DATA.destinations.filter((d) => state.wishlist.includes(d.id));
    if (savedItems.length === 0) {
      body.innerHTML = `
        <div class="empty-state">
          <strong>Your wishlist is empty</strong>
          <p>Tap the heart icon on any destination card to save it for later.</p>
        </div>`;
      return;
    }
    body.innerHTML = savedItems.map((d) => `
      <div class="drawer-card">
        <div class="wish-item">
          <img src="${escapeHTML(d.image)}" alt="${escapeHTML(d.location)}" />
          <div style="flex:1;min-width:0;">
            <strong>${escapeHTML(d.name)}</strong>
            <div class="muted" style="font-size:0.8rem;">${escapeHTML(d.location)}</div>
            <strong style="color:var(--primary);font-size:0.9rem;">${formatMoney(d.priceUSD)}</strong>
          </div>
        </div>
        <div style="display:flex;gap:0.5rem;">
          <button class="btn btn-primary btn-sm" type="button" data-book-dest="${escapeHTML(d.id)}">Book Now</button>
          <button class="btn btn-outline btn-sm" type="button" data-toggle-wish="${escapeHTML(d.id)}">Remove</button>
        </div>
      </div>
    `).join('');
  }

  async function toggleWishlist(id) {
    if (state.apiLive) {
      try {
        pulseCloudSync();
        const res = await apiRequest('/api/wishlist/toggle', {
          method: 'POST',
          body: JSON.stringify({ destinationId: id })
        });
        state.wishlist = res.items || [];
        toast(res.saved ? 'Saved to your cloud wishlist' : 'Removed from saved places', res.saved ? 'success' : 'info');
      } catch (err) {
        toast(err.message, 'error');
        return;
      }
    } else {
      const idx = state.wishlist.indexOf(id);
      if (idx >= 0) {
        state.wishlist.splice(idx, 1);
        toast('Removed from saved places');
      } else {
        state.wishlist.push(id);
        toast('Saved to your cloud wishlist', 'success');
      }
    }
    cloudStore.set(STORAGE_KEYS.wishlist, state.wishlist);
    updateBadges();
    renderDestinations();
    if (!$('#wishlistDrawer').hidden) renderWishlistDrawer();
  }

  function setActiveSearchTab(tab) {
    state.tab = tab;
    $$('.search-tab').forEach((btn) => {
      const active = btn.getAttribute('data-tab') === tab;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    const form = $('#searchForm');
    const originField = $('#originField');
    const swapBtn = $('#swapRouteBtn');
    const isHotel = tab === 'hotels';
    originField.hidden = isHotel;
    swapBtn.hidden = isHotel;
    form.classList.toggle('no-origin', isHotel);
    $('#destLabel').textContent = isHotel ? 'City or Hotel' : tab === 'packages' ? 'Where to?' : 'To';
    $('#departLabel').textContent = isHotel ? 'Check-in' : tab === 'transfers' ? 'Pickup Date' : 'Departure';
    $('#returnLabel').textContent = isHotel ? 'Check-out' : 'Return';
  }

  // ==================== EVENT LISTENERS ====================
  function bindEvents() {
    $('#themeToggle').addEventListener('click', () => {
      state.theme = state.theme === 'dark' ? 'light' : 'dark';
      applyTheme();
      cloudStore.set(STORAGE_KEYS.theme, state.theme);
    });

    $('#currencySelect').value = state.currency;
    $('#currencySelect').addEventListener('change', (e) => {
      state.currency = e.target.value;
      cloudStore.set(STORAGE_KEYS.currency, state.currency);
      renderDestinations();
      if (!$('#liveResultsSection').hidden) {
        renderLiveResults(state.tab, $('#originInput').value, $('#destInput').value);
      }
      if (!$('#tripsDrawer').hidden) renderTripsDrawer();
      if (!$('#wishlistDrawer').hidden) renderWishlistDrawer();
      toast(`Currency switched to ${state.currency}`);
    });

    $('#mobileMenuBtn').addEventListener('click', () => {
      const links = $('#navLinks');
      const open = links.classList.toggle('open');
      $('#mobileMenuBtn').setAttribute('aria-expanded', open ? 'true' : 'false');
    });

    $$('[data-jump-tab]').forEach((link) => {
      link.addEventListener('click', () => {
        setActiveSearchTab(link.getAttribute('data-jump-tab'));
        $('#navLinks').classList.remove('open');
      });
    });

    $$('.search-tab').forEach((btn) => {
      btn.addEventListener('click', () => setActiveSearchTab(btn.getAttribute('data-tab')));
    });

    $('#swapRouteBtn').addEventListener('click', () => {
      const a = $('#originInput');
      const b = $('#destInput');
      const tmp = a.value;
      a.value = b.value;
      b.value = tmp;
    });

    const pop = $('#travelersPopover');
    $('#travelersToggle').addEventListener('click', () => {
      pop.hidden = !pop.hidden;
      $('#travelersToggle').setAttribute('aria-expanded', !pop.hidden ? 'true' : 'false');
    });
    $('#applyTravelersBtn').addEventListener('click', () => {
      pop.hidden = true;
      $('#travelersToggle').setAttribute('aria-expanded', 'false');
    });
    $$('[data-step]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const field = btn.getAttribute('data-step');
        const delta = Number(btn.getAttribute('data-delta'));
        if (field === 'adults') state.adults = Math.max(1, Math.min(9, state.adults + delta));
        if (field === 'children') state.children = Math.max(0, Math.min(6, state.children + delta));
        updateTravelersUI();
      });
    });
    $('#cabinSelect').addEventListener('change', (e) => {
      state.cabin = e.target.value;
      updateTravelersUI();
    });
    document.addEventListener('click', (e) => {
      if (!e.target.closest('.travelers-field')) pop.hidden = true;
    });

    ['hotelMaxPrice', 'hotelMinRating'].forEach((id) => {
      const control = $('#' + id);
      control.addEventListener('change', () => {
        if (state.tab === 'hotels' && !$('#liveResultsSection').hidden) {
          renderLiveResults('hotels', $('#originInput').value, $('#destInput').value);
        }
      });
    });

    $('#searchForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const dest = $('#destInput').value.trim();
      const origin = $('#originInput').value.trim();
      pulseCloudSync();
      if (state.tab === 'packages') {
        $('#liveResultsSection').hidden = true;
        state.searchQuery = dest;
        renderDestinations();
        $('#explore').scrollIntoView({ behavior: 'smooth' });
        if (dest) toast(`Filtered packages for "${dest}"`, 'success');
      } else {
        await renderLiveResults(state.tab, origin, dest || 'Santorini, Greece');
        toast(`Fetched live ${state.tab} results from cloud`, 'success');
      }
    });

    $('#clearLiveResultsBtn').addEventListener('click', () => {
      $('#liveResultsSection').hidden = true;
      $('#explore').scrollIntoView({ behavior: 'smooth' });
    });

    $$('[data-quick]').forEach((chip) => {
      chip.addEventListener('click', () => {
        const q = chip.getAttribute('data-quick');
        $('#destInput').value = q;
        setActiveSearchTab('packages');
        $('#liveResultsSection').hidden = true;
        state.searchQuery = q;
        renderDestinations();
        $('#explore').scrollIntoView({ behavior: 'smooth' });
      });
    });

    $$('#categoryBar .cat-pill').forEach((pill) => {
      pill.addEventListener('click', () => {
        $$('#categoryBar .cat-pill').forEach((p) => p.classList.remove('active'));
        pill.classList.add('active');
        state.category = pill.getAttribute('data-category');
        renderDestinations();
      });
    });

    $('#maxPriceRange').addEventListener('input', (e) => {
      state.maxPriceUSD = Number(e.target.value);
      renderDestinations();
    });
    $('#sortSelect').addEventListener('change', (e) => {
      state.sortBy = e.target.value;
      renderDestinations();
    });
    $('#resetFiltersBtn').addEventListener('click', () => {
      state.category = 'all';
      state.searchQuery = '';
      state.maxPriceUSD = 2500;
      $('#destInput').value = '';
      $('#maxPriceRange').value = 2500;
      $$('#categoryBar .cat-pill').forEach((p) => p.classList.toggle('active', p.getAttribute('data-category') === 'all'));
      renderDestinations();
    });

    $('#wishlistBtn').addEventListener('click', () => {
      renderWishlistDrawer();
      openModal('wishlistDrawer');
    });
    $('#myTripsBtn').addEventListener('click', () => {
      renderTripsDrawer();
      openModal('tripsDrawer');
    });
    $$('[data-trip-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        $$('[data-trip-filter]').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        state.tripFilter = btn.getAttribute('data-trip-filter');
        renderTripsDrawer();
      });
    });

    $('#authBtn').addEventListener('click', async () => {
      if (state.user) {
        if (state.apiLive) {
          try { await apiRequest('/api/auth/signout', { method: 'POST' }); } catch {}
        }
        state.user = null;
        state.token = null;
        cloudStore.set(STORAGE_KEYS.user, null);
        cloudStore.set(STORAGE_KEYS.token, null);
        if (state.apiLive) {
          try {
            const [w, b] = await Promise.all([apiRequest('/api/wishlist'), apiRequest('/api/bookings')]);
            state.wishlist = w.items || [];
            state.bookings = b.bookings || [];
          } catch {}
        }
        updateBadges();
        renderDestinations();
        toast('Signed out of Traval Go Cloud');
      } else {
        openModal('authModal');
      }
    });

    $$('[data-auth-mode]').forEach((tab) => {
      tab.addEventListener('click', () => {
        state.authMode = tab.getAttribute('data-auth-mode');
        $$('[data-auth-mode]').forEach((t) => t.classList.toggle('active', t === tab));
        const isSignup = state.authMode === 'signup';
        $('#authNameGroup').hidden = !isSignup;
        $('#authTitle').textContent = isSignup ? 'Create your cloud account' : 'Sign in to Traval Go';
        $('#authSubmitBtn').textContent = isSignup ? 'Create Account' : 'Sign In';
      });
    });

    $('#authForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = $('#authEmail').value.trim();
      const password = $('#authPassword').value;
      const nameInput = $('#authName').value.trim();

      if (state.apiLive) {
        try {
          const endpoint = state.authMode === 'signup' ? '/api/auth/signup' : '/api/auth/signin';
          const res = await apiRequest(endpoint, {
            method: 'POST',
            body: JSON.stringify({ name: nameInput, email, password })
          });
          state.token = res.token;
          state.user = res.user;
          cloudStore.set(STORAGE_KEYS.token, state.token);
          cloudStore.set(STORAGE_KEYS.user, state.user);
          const [w, b] = await Promise.all([apiRequest('/api/wishlist'), apiRequest('/api/bookings')]);
          state.wishlist = w.items || [];
          state.bookings = b.bookings || [];
          updateBadges();
          renderDestinations();
          closeModal('authModal');
          toast(`Welcome, ${state.user.name}! Cloud profile synced.`, 'success');
        } catch (err) {
          toast(err.message, 'error');
        }
        return;
      }

      const name = state.authMode === 'signup' && nameInput
        ? nameInput
        : email.split('@')[0].replace(/[._-]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
      state.user = { name, email };
      cloudStore.set(STORAGE_KEYS.user, state.user);
      updateBadges();
      closeModal('authModal');
      toast(`Welcome, ${name}! Cloud profile synced.`, 'success');
    });

    $('#newsletterForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = $('#newsletterEmail').value.trim();
      if (!email) return;
      if (state.apiLive) {
        try {
          const res = await apiRequest('/api/newsletter', {
            method: 'POST',
            body: JSON.stringify({ email })
          });
          e.target.reset();
          toast(res.alreadySubscribed ? `${email} is already subscribed!` : `Subscribed ${email} to fare alerts!`, 'success');
        } catch (err) {
          toast(err.message, 'error');
        }
        return;
      }
      e.target.reset();
      toast(`Subscribed ${email} to Traval Go fare alerts!`, 'success');
    });

    document.addEventListener('click', async (e) => {
      const wishBtn = e.target.closest('[data-toggle-wish]');
      if (wishBtn) {
        await toggleWishlist(wishBtn.getAttribute('data-toggle-wish'));
        return;
      }

      const detailBtn = e.target.closest('[data-open-detail]');
      if (detailBtn) {
        openDestinationDetail(detailBtn.getAttribute('data-open-detail'));
        return;
      }

      const bookDestBtn = e.target.closest('[data-book-dest]');
      if (bookDestBtn) {
        const d = DATA.destinations.find((x) => x.id === bookDestBtn.getAttribute('data-book-dest'));
        if (d) {
          startCheckout({ id: d.id, type: 'Package', title: d.name, location: d.location, basePriceUSD: d.priceUSD });
        }
        return;
      }

      const bookLiveBtn = e.target.closest('[data-book-live]');
      if (bookLiveBtn) {
        const item = (state._lastLiveItems || []).find((x) => x.id === bookLiveBtn.getAttribute('data-book-live'));
        if (item && ['Bus', 'Train'].includes(item.type)) {
          try {
            const seatData = await apiRequest(`/api/seats/${encodeURIComponent(item.id)}`);
            state.pendingSeatItem = item;
            state.selectedSeats = [];
            $('#seatGrid').innerHTML = (seatData.seats || []).map((seat) => `<button type="button" class="seat-button ${seat.status === 'booked' ? 'booked' : ''}" data-seat-id="${escapeHTML(seat.id)}" ${seat.status === 'booked' ? 'disabled' : ''}>${escapeHTML(seat.id)}</button>`).join('');
            $('#selectedSeatSummary').textContent = 'No seats selected';
            $('#continueSeatSelectionBtn').disabled = true;
            openModal('seatSelectionModal');
          } catch (err) { toast(err.message || 'Seat map could not be loaded.', 'error'); }
        } else if (item) {
          startCheckout({ id: item.id, type: item.type, title: item.title, location: item.location, basePriceUSD: item.priceUSD, cabin: item.cabin || state.cabin });
        }
        return;
      }

      const seatButton = e.target.closest('[data-seat-id]');
      if (seatButton && !seatButton.disabled) {
        const seatId = seatButton.getAttribute('data-seat-id');
        state.selectedSeats = state.selectedSeats.includes(seatId) ? state.selectedSeats.filter((x) => x !== seatId) : [...state.selectedSeats, seatId];
        seatButton.classList.toggle('selected', state.selectedSeats.includes(seatId));
        $('#selectedSeatSummary').textContent = state.selectedSeats.length ? `Selected seats: ${state.selectedSeats.join(', ')}` : 'No seats selected';
        $('#continueSeatSelectionBtn').disabled = state.selectedSeats.length === 0;
        return;
      }

      if (e.target.closest('#continueSeatSelectionBtn') && state.pendingSeatItem && state.selectedSeats.length) {
        const item = state.pendingSeatItem;
        closeModal('seatSelectionModal');
        startCheckout({ id: item.id, type: item.type, title: item.title, location: item.location, basePriceUSD: item.priceUSD, cabin: item.cabin || state.cabin, seatNumbers: [...state.selectedSeats] });
        if (state.checkout) { state.checkout.specialRequests = `Selected seats: ${state.selectedSeats.join(', ')}`; renderCheckout(); }
        state.pendingSeatItem = null;
        return;
      }

      const couponBtn = e.target.closest('[data-copy-coupon]');
      if (couponBtn) {
        const code = couponBtn.getAttribute('data-copy-coupon');
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(code).catch(() => {});
        }
        toast(`Copied promo code ${code}! Apply at checkout.`, 'success');
        return;
      }

      const applyCouponBtn = e.target.closest('#applyCouponBtn');
      if (applyCouponBtn && state.checkout) {
        const raw = ($('#checkoutCouponInput').value || '').trim().toUpperCase();
        if (state.apiLive) {
          try {
            const res = await apiRequest('/api/coupons/validate', {
              method: 'POST',
              body: JSON.stringify({ code: raw })
            });
            state.checkout.coupon = res.coupon;
            renderCheckout();
            toast(`Applied ${res.coupon.code} (−${res.coupon.discountPercent}%)!`, 'success');
          } catch (err) {
            toast(err.message || 'Invalid promo code.', 'error');
          }
          return;
        }
        const found = DATA.coupons.find((c) => c.code === raw);
        if (found) {
          state.checkout.coupon = found;
          renderCheckout();
          toast(`Applied ${found.code} (−${found.discountPercent}%)!`, 'success');
        } else {
          toast('Invalid promo code. Try TRAVAL20, CLOUDFLY, or FIRSTTRIP.', 'error');
        }
        return;
      }

      const payBtn = e.target.closest('[data-pay]');
      if (payBtn && state.checkout) {
        state.checkout.paymentMethod = payBtn.getAttribute('data-pay');
        renderCheckout();
        return;
      }

      if (e.target.closest('#backToStep1Btn') && state.checkout) {
        state.checkout.step = 1;
        renderCheckout();
        return;
      }

      if (e.target.closest('#finishBookingBtn')) {
        closeModal('bookingModal');
        renderTripsDrawer();
        openModal('tripsDrawer');
        return;
      }

      const viewTicketBtn = e.target.closest('[data-view-ticket]');
      if (viewTicketBtn) {
        openTicketModal(viewTicketBtn.getAttribute('data-view-ticket'));
        return;
      }

      if (e.target.closest('#printTicketBtn')) {
        window.print();
        return;
      }

      const cancelBtn = e.target.closest('[data-cancel-trip]');
      if (cancelBtn) {
        const pnr = cancelBtn.getAttribute('data-cancel-trip');
        if (state.apiLive) {
          try {
            const res = await apiRequest(`/api/bookings/${encodeURIComponent(pnr)}/cancel`, { method: 'POST' });
            const idx = state.bookings.findIndex((b) => b.pnr === pnr);
            if (idx >= 0) state.bookings[idx] = res.booking;
            cloudStore.set(STORAGE_KEYS.bookings, state.bookings);
            updateBadges();
            renderTripsDrawer();
            toast(`Booking ${pnr} cancelled and synced to cloud`);
          } catch (err) {
            toast(err.message, 'error');
          }
          return;
        }
        const booking = state.bookings.find((b) => b.pnr === pnr);
        if (booking) {
          booking.status = 'cancelled';
          cloudStore.set(STORAGE_KEYS.bookings, state.bookings);
          updateBadges();
          renderTripsDrawer();
          toast(`Booking ${pnr} cancelled and synced to cloud`);
        }
        return;
      }

      const closeM = e.target.closest('[data-close-modal]');
      if (closeM) closeModal(closeM.getAttribute('data-close-modal'));

      const closeD = e.target.closest('[data-close-drawer]');
      if (closeD) closeModal(closeD.getAttribute('data-close-drawer'));

      if (e.target.classList.contains('modal-backdrop') || e.target.classList.contains('drawer-backdrop')) {
        closeModal(e.target.id);
      }
    });

    document.addEventListener('change', (e) => {
      if (e.target.matches('[data-addon]') && state.checkout) {
        const id = e.target.getAttribute('data-addon');
        if (e.target.checked) {
          if (!state.checkout.addons.includes(id)) state.checkout.addons.push(id);
        } else {
          state.checkout.addons = state.checkout.addons.filter((x) => x !== id);
        }
        const summary = $('.summary-box', $('#bookingModalBody'));
        if (summary) summary.outerHTML = renderSummaryBox(true);
      }
    });

    document.addEventListener('submit', async (e) => {
      if (e.target.id === 'checkoutStep1Form' && state.checkout) {
        e.preventDefault();
        state.checkout.travelerName = $('#coName').value.trim();
        state.checkout.travelerEmail = $('#coEmail').value.trim();
        state.checkout.travelerPhone = $('#coPhone').value.trim();
        state.checkout.guests = Math.max(1, Number($('#coGuests').value) || 1);
        state.checkout.specialRequests = $('#coReq').value.trim();
        state.checkout.step = 2;
        renderCheckout();
      } else if (e.target.id === 'checkoutStep2Form' && state.checkout) {
        e.preventDefault();
        const btn = $('#confirmPayBtn');
        if (btn) {
          btn.disabled = true;
          btn.textContent = 'Confirming in Cloud…';
        }
        pulseCloudSync();

        if (state.apiLive) {
          try {
            const res = await apiRequest('/api/bookings', {
              method: 'POST',
              body: JSON.stringify({
                itemId: state.checkout.item.id,
                title: state.checkout.item.title,
                location: state.checkout.item.location,
                cabin: state.checkout.cabin,
                departDate: state.checkout.departDate,
                returnDate: state.checkout.returnDate,
                guests: state.checkout.guests,
                travelerName: state.checkout.travelerName,
                travelerEmail: state.checkout.travelerEmail,
                travelerPhone: state.checkout.travelerPhone,
                specialRequests: state.checkout.specialRequests,
                addons: state.checkout.addons,
                couponCode: state.checkout.coupon ? state.checkout.coupon.code : null,
                paymentMethod: state.checkout.paymentMethod
              })
            });
            const booking = res.booking;
            state.bookings.unshift(booking);
            cloudStore.set(STORAGE_KEYS.bookings, state.bookings);
            updateBadges();
            state.checkout.confirmedBooking = booking;
            state.checkout.step = 3;
            renderCheckout();
            toast(`Confirmed! E-ticket ${booking.pnr} saved in cloud DB.`, 'success');
          } catch (err) {
            if (btn) {
              btn.disabled = false;
              btn.textContent = `Confirm & Pay ${formatMoney(calculateTotals().total)}`;
            }
            toast(err.message, 'error');
          }
          return;
        }

        setTimeout(() => {
          const totals = calculateTotals();
          const booking = {
            pnr: generatePNR(),
            type: state.checkout.item.type,
            title: state.checkout.item.title,
            location: state.checkout.item.location,
            departDate: state.checkout.departDate,
            guests: state.checkout.guests,
            travelerName: state.checkout.travelerName,
            travelerEmail: state.checkout.travelerEmail,
            totalUSD: totals.total,
            status: 'confirmed',
            bookedAt: new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })
          };
          state.bookings.unshift(booking);
          cloudStore.set(STORAGE_KEYS.bookings, state.bookings);
          updateBadges();
          state.checkout.confirmedBooking = booking;
          state.checkout.step = 3;
          renderCheckout();
          toast(`Confirmed! E-ticket ${booking.pnr} generated.`, 'success');
        }, 650);
      }
    });

    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      const open = $$('.modal-backdrop:not([hidden]), .drawer-backdrop:not([hidden])');
      if (open.length > 0) closeModal(open[open.length - 1].id);
    });
  }

  // ==================== INIT ====================
  function init() {
    $('#yearNow').textContent = new Date().getFullYear();
    applyTheme();
    initDates();
    updateTravelersUI();
    updateBadges();
    renderDestinations();
    renderDeals();
    renderReviews();
    bindEvents();
    bootstrapCloudApi();
  }

  init();
})();
