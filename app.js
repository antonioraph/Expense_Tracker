(function () {
  // Generate OHV Home-Screen Icon & Manifest
  try {
    var c = document.createElement('canvas');
    c.width = 512;
    c.height = 512;
    var ctx = c.getContext('2d');
    ctx.fillStyle = '#080d18';
    ctx.fillRect(0, 0, 512, 512);
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.45)';
    ctx.lineWidth = 10;
    ctx.strokeRect(24, 24, 464, 464);
    ctx.beginPath();
    ctx.moveTo(106, 178);
    ctx.lineTo(256, 78);
    ctx.lineTo(406, 178);
    ctx.lineWidth = 22;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#f59e0b';
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 134px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('OHV', 256, 286);
    ctx.fillStyle = '#fbbf24';
    ctx.font = '700 26px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillText('EXPENSE LEDGER', 256, 418);

    var iconUrl = c.toDataURL('image/png');
    var appleIcon = document.getElementById('dynamic-apple-icon');
    var favIcon = document.getElementById('dynamic-favicon');
    var prevImg = document.getElementById('icon-preview-img');
    if (appleIcon) appleIcon.href = iconUrl;
    if (favIcon) favIcon.href = iconUrl;
    if (prevImg) prevImg.src = iconUrl;

    var manifest = {
      name: 'Ohvertime Properties LLC — Expense Ledger',
      short_name: 'OHV Ledger',
      start_url: '.',
      display: 'standalone',
      background_color: '#080d18',
      theme_color: '#080d18',
      icons: [{ src: iconUrl, sizes: '512x512', type: 'image/png', purpose: 'any maskable' }]
    };
    var manifestEl = document.getElementById('dynamic-manifest');
    if (manifestEl) {
      manifestEl.href = 'data:application/manifest+json;charset=utf-8,' + encodeURIComponent(JSON.stringify(manifest));
    }
  } catch (e) {}

  var warn = document.getElementById('script-warning');
  if (warn) warn.style.display = 'none';

  var LEGACY_KEYS = {
    entries: 'ohvertime_ledger_entries_v2',
    props: 'ohvertime_ledger_props_v2',
    vendors: 'ohvertime_ledger_vendors_v2',
    routes: 'ohvertime_ledger_routes_v2'
  };
  var SYNC_CODE_KEY = 'ohvertime_cloud_sync_code_v1';
  var CLOUD_BASE_URL = 'https://ohvertime-ledger-default-rtdb.firebaseio.com/ledgers';

  var DEFAULT_PROPS = ['102 Church St, Bethesda, OH', 'General / Overhead (Ohvertime LLC)'];
  var DEFAULT_VENDORS = ["Lowe's - St. Clairsville", "Home Depot", "84 Lumber", "Menards", "Ace Hardware"];
  var DEFAULT_ROUTES = [
    { id: 'rt_1', label: 'Shadyside -> 102 Church St (RT)', division: 'Rental', property: '102 Church St, Bethesda, OH', from: 'Shadyside, OH', to: '102 Church St, Bethesda, OH (Round Trip)', miles: 34.0, purpose: 'Rental inspection / maintenance' },
    { id: 'rt_2', label: "Shadyside -> Lowe's St. C (RT)", division: 'Construction', property: 'General / Overhead (Ohvertime LLC)', from: 'Shadyside, OH', to: "Lowe's St. Clairsville, OH (Round Trip)", miles: 24.0, purpose: 'Material & supply pickup' }
  ];

  var memFallback = {};
  var safeStorage = {
    get: function (k) { try { return window.localStorage.getItem(k); } catch (e) { return memFallback[k] || null; } },
    set: function (k, v) { try { window.localStorage.setItem(k, v); } catch (e) { memFallback[k] = v; } },
    remove: function (k) { try { window.localStorage.removeItem(k); } catch (e) { delete memFallback[k]; } }
  };

  var DB_NAME = 'OhvertimeLedgerDB';
  var DB_VERSION = 1;
  var dbInstance = null;
  var idbAvailable = true;
  var memStore = { meta: {}, entries: {}, receipts: {} };

  function openLedgerDB() {
    return new Promise(function (resolve) {
      if (!window.indexedDB) { idbAvailable = false; return resolve(null); }
      try {
        var req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = function (e) {
          var db = e.target.result;
          if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta');
          if (!db.objectStoreNames.contains('entries')) db.createObjectStore('entries', { keyPath: 'id' });
          if (!db.objectStoreNames.contains('receipts')) db.createObjectStore('receipts');
        };
        req.onsuccess = function (e) { dbInstance = e.target.result; resolve(dbInstance); };
        req.onerror = function () { idbAvailable = false; resolve(null); };
      } catch (err) { idbAvailable = false; resolve(null); }
    });
  }

  function idbGetMeta(key) {
    return new Promise(function (resolve) {
      if (!dbInstance) return resolve(memStore.meta[key]);
      var tx = dbInstance.transaction('meta', 'readonly');
      var req = tx.objectStore('meta').get(key);
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { resolve(undefined); };
    });
  }

  function idbSetMeta(key, val) {
    return new Promise(function (resolve) {
      memStore.meta[key] = val;
      if (!dbInstance) return resolve();
      var tx = dbInstance.transaction('meta', 'readwrite');
      tx.objectStore('meta').put(val, key);
      tx.oncomplete = function () { resolve(); };
      tx.onerror = function () { resolve(); };
    });
  }

  function idbGetAllEntries() {
    return new Promise(function (resolve) {
      if (!dbInstance) return resolve(Object.values(memStore.entries));
      var tx = dbInstance.transaction('entries', 'readonly');
      var req = tx.objectStore('entries').getAll();
      req.onsuccess = function () { resolve(req.result || []); };
      req.onerror = function () { resolve([]); };
    });
  }

  function idbPutEntry(entry) {
    return new Promise(function (resolve) {
      memStore.entries[entry.id] = entry;
      if (!dbInstance) return resolve();
      var tx = dbInstance.transaction('entries', 'readwrite');
      tx.objectStore('entries').put(entry);
      tx.oncomplete = function () { resolve(); };
      tx.onerror = function () { resolve(); };
    });
  }

  function idbDeleteEntry(id) {
    return new Promise(function (resolve) {
      delete memStore.entries[id];
      delete memStore.receipts[id];
      if (!dbInstance) return resolve();
      var tx = dbInstance.transaction(['entries', 'receipts'], 'readwrite');
      tx.objectStore('entries').delete(id);
      tx.objectStore('receipts').delete(id);
      tx.oncomplete = function () { resolve(); };
      tx.onerror = function () { resolve(); };
    });
  }

  function idbReplaceAllEntries(list) {
    return new Promise(function (resolve) {
      memStore.entries = {};
      list.forEach(function (item) { memStore.entries[item.id] = item; });
      if (!dbInstance) return resolve();
      var tx = dbInstance.transaction('entries', 'readwrite');
      var store = tx.objectStore('entries');
      store.clear();
      list.forEach(function (item) { store.put(item); });
      tx.oncomplete = function () { resolve(); };
      tx.onerror = function () { resolve(); };
    });
  }

  function idbPutReceipt(entryId, dataUrl) {
    return new Promise(function (resolve) {
      memStore.receipts[entryId] = dataUrl;
      if (!dbInstance) return resolve();
      var tx = dbInstance.transaction('receipts', 'readwrite');
      tx.objectStore('receipts').put(dataUrl, entryId);
      tx.oncomplete = function () { resolve(); };
      tx.onerror = function () { resolve(); };
    });
  }

  function idbGetReceipt(entryId) {
    return new Promise(function (resolve) {
      if (memStore.receipts[entryId]) return resolve(memStore.receipts[entryId]);
      if (!dbInstance) return resolve(null);
      var tx = dbInstance.transaction('receipts', 'readonly');
      var req = tx.objectStore('receipts').get(entryId);
      req.onsuccess = function () { resolve(req.result || null); };
      req.onerror = function () { resolve(null); };
    });
  }

  function idbGetAllReceiptsMap() {
    return new Promise(function (resolve) {
      if (!dbInstance) return resolve(Object.assign({}, memStore.receipts));
      var tx = dbInstance.transaction('receipts', 'readonly');
      var store = tx.objectStore('receipts');
      var result = {};
      var req = store.openCursor();
      req.onsuccess = function (e) {
        var cursor = e.target.result;
        if (cursor) { result[cursor.key] = cursor.value; cursor.continue(); }
        else { resolve(result); }
      };
      req.onerror = function () { resolve({}); };
    });
  }

  function idbGetReceiptCount() {
    return new Promise(function (resolve) {
      if (!dbInstance) return resolve(Object.keys(memStore.receipts).length);
      var tx = dbInstance.transaction('receipts', 'readonly');
      var req = tx.objectStore('receipts').count();
      req.onsuccess = function () { resolve(req.result || 0); };
      req.onerror = function () { resolve(0); };
    });
  }

  var entries = [];
  var properties = DEFAULT_PROPS.slice();
  var vendors = DEFAULT_VENDORS.slice();
  var routes = DEFAULT_ROUTES.slice();
  var expDivision = 'Rental';
  var mileDivision = 'Rental';
  var expTaxTreatment = 'Repair';
  var manualRateOverride = false;
  var currentReceiptDataUrl = '';
  var activeModalReceiptUrl = '';
  var activeModalReceiptName = 'receipt.jpg';
  var syncCode = safeStorage.get(SYNC_CODE_KEY) || '';
  var syncTimer = null;

  function todayISO() {
    var d = new Date();
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().split('T')[0];
  }

  function showToast(msg, isError) {
    var t = document.getElementById('toast');
    t.textContent = msg;
    t.style.background = isError ? '#ef4444' : '#10b981';
    t.style.color = isError ? '#fff' : '#052e16';
    t.style.display = 'block';
    clearTimeout(window._toastTimer);
    window._toastTimer = setTimeout(function () { t.style.display = 'none'; }, 2500);
  }

  function formatMoney(n) {
    return '$' + Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function get2026IRSRate(dateStr) {
    return (!dateStr || dateStr < '2026-07-01') ? 0.725 : 0.760;
  }

  function escapeHTML(str) {
    return String(str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  async function migrateFromLegacyStorage() {
    if (await idbGetMeta('legacy_migrated_v1')) return;
    try {
      var oldProps = safeStorage.get(LEGACY_KEYS.props);
      var oldVendors = safeStorage.get(LEGACY_KEYS.vendors);
      var oldRoutes = safeStorage.get(LEGACY_KEYS.routes);
      var oldEntries = safeStorage.get(LEGACY_KEYS.entries);
      if (oldProps) await idbSetMeta('properties', JSON.parse(oldProps));
      if (oldVendors) await idbSetMeta('vendors', JSON.parse(oldVendors));
      if (oldRoutes) await idbSetMeta('routes', JSON.parse(oldRoutes));
      if (oldEntries) {
        var list = JSON.parse(oldEntries);
        for (var i = 0; i < list.length; i++) {
          var item = list[i];
          if (item.receiptDataUrl) {
            await idbPutReceipt(item.id, item.receiptDataUrl);
            item.hasReceipt = true;
            delete item.receiptDataUrl;
          }
          await idbPutEntry(item);
        }
      }
    } catch (e) {}
    await idbSetMeta('legacy_migrated_v1', true);
  }

  async function loadAllFromIDB() {
    var p = await idbGetMeta('properties');
    var v = await idbGetMeta('vendors');
    var r = await idbGetMeta('routes');
    var e = await idbGetAllEntries();
    properties = Array.isArray(p) && p.length ? p : DEFAULT_PROPS.slice();
    vendors = Array.isArray(v) && v.length ? v : DEFAULT_VENDORS.slice();
    routes = Array.isArray(r) && r.length ? r : DEFAULT_ROUTES.slice();
    entries = Array.isArray(e) ? e : [];
  }

  async function persistMetaToIDB(triggerSync) {
    if (triggerSync === undefined) triggerSync = true;
    await idbSetMeta('properties', properties);
    await idbSetMeta('vendors', vendors);
    await idbSetMeta('routes', routes);
    await idbSetMeta('updatedAt', Date.now());
    if (triggerSync && syncCode) scheduleCloudSync();
  }

  function updateSyncHeaderUI(statusText) {
    var pill = document.getElementById('header-sync-pill');
    var lbl = document.getElementById('header-sync-label');
    if (syncCode) {
      pill.classList.add('online');
      lbl.textContent = statusText || syncCode;
    } else {
      pill.classList.remove('online');
      lbl.textContent = idbAvailable ? 'IndexedDB' : 'Local';
    }
  }

  function scheduleCloudSync() {
    if (!syncCode) return;
    updateSyncHeaderUI('Syncing...');
    clearTimeout(syncTimer);
    syncTimer = setTimeout(function () { pushToCloud(); }, 1100);
  }

  async function pushToCloud(specificReceiptId, deletedReceiptId) {
    if (!syncCode) return;
    try {
      var cleanEntries = entries.map(function (e) { var c = Object.assign({}, e); delete c.receiptDataUrl; return c; });
      var res = await fetch(CLOUD_BASE_URL + '/' + encodeURIComponent(syncCode) + '/ledger.json', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ updatedAt: Date.now(), properties: properties, vendors: vendors, routes: routes, entries: cleanEntries })
      });
      if (!res.ok) throw new Error('Cloud write failed');
      if (specificReceiptId) {
        var rData = await idbGetReceipt(specificReceiptId);
        if (rData) {
          await fetch(CLOUD_BASE_URL + '/' + encodeURIComponent(syncCode) + '/receipts/' + encodeURIComponent(specificReceiptId) + '.json', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ dataUrl: rData, updatedAt: Date.now() })
          });
        }
      }
      if (deletedReceiptId) {
        await fetch(CLOUD_BASE_URL + '/' + encodeURIComponent(syncCode) + '/receipts/' + encodeURIComponent(deletedReceiptId) + '.json', { method: 'DELETE' });
      }
      var nowStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      updateSyncHeaderUI(syncCode);
      document.getElementById('sync-last-status').textContent = 'Synced at ' + nowStr;
    } catch (e) {
      updateSyncHeaderUI('Offline');
      document.getElementById('sync-last-status').textContent = 'Offline — saved locally in IndexedDB';
    }
  }

  async function pullFromCloud(codeToPull, quiet) {
    if (!codeToPull) codeToPull = syncCode;
    if (!codeToPull) return false;
    try {
      var res = await fetch(CLOUD_BASE_URL + '/' + encodeURIComponent(codeToPull) + '/ledger.json');
      if (!res.ok) throw new Error('Network error');
      var data = await res.json();
      if (!data) { await pushToCloud(); return true; }
      if (Array.isArray(data.properties) && data.properties.length) properties = data.properties;
      if (Array.isArray(data.vendors)) vendors = data.vendors;
      if (Array.isArray(data.routes)) routes = data.routes;
      if (Array.isArray(data.entries)) {
        var localReceipts = await idbGetAllReceiptsMap();
        var merged = [];
        for (var i = 0; i < data.entries.length; i++) {
          var item = data.entries[i];
          if (item.hasReceipt && !localReceipts[item.id]) {
            try {
              var rRes = await fetch(CLOUD_BASE_URL + '/' + encodeURIComponent(codeToPull) + '/receipts/' + encodeURIComponent(item.id) + '.json');
              if (rRes.ok) {
                var rObj = await rRes.json();
                if (rObj && rObj.dataUrl) await idbPutReceipt(item.id, rObj.dataUrl);
              }
            } catch (err) {}
          }
          merged.push(item);
        }
        entries = merged;
        await idbReplaceAllEntries(entries);
      }
      await persistMetaToIDB(false);
      refreshAllUI();
      var nowStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      updateSyncHeaderUI(codeToPull);
      document.getElementById('sync-last-status').textContent = 'Synced at ' + nowStr;
      if (!quiet) showToast('Synced with cloud');
      return true;
    } catch (e) {
      updateSyncHeaderUI('Offline');
      if (!quiet) showToast('Could not reach cloud (using IndexedDB)', true);
      return false;
    }
  }

  async function updateStorageStats() {
    var receiptCount = await idbGetReceiptCount();
    document.getElementById('idb-counts-text').textContent = entries.length + ' ledger entries \u2022 ' + receiptCount + ' receipt photos stored locally';
    if (navigator.storage && navigator.storage.estimate) {
      try {
        var est = await navigator.storage.estimate();
        var used = est.usage || 0;
        var quota = est.quota || 0;
        document.getElementById('idb-used-text').textContent = 'Used: ' + (used > 1048576 ? (used / 1048576).toFixed(2) + ' MB' : Math.max(1, Math.round(used / 1024)) + ' KB');
        document.getElementById('idb-quota-text').textContent = 'Available: ' + (quota > 1073741824 ? (quota / 1073741824).toFixed(1) + ' GB' : Math.round(quota / 1048576) + ' MB');
        document.getElementById('idb-meter-fill').style.width = (quota > 0 ? Math.min(100, Math.max(2, (used / quota) * 100)) : 4).toFixed(1) + '%';
      } catch (e) {}
    }
    if (navigator.storage && navigator.storage.persisted) {
      try {
        var locked = await navigator.storage.persisted();
        document.getElementById('idb-persist-badge').textContent = locked ? 'Storage Locked (Persistent)' : 'Standard Browser Quota';
      } catch (e) {}
    }
  }

  function openSyncModal() {
    updateStorageStats();
    document.getElementById('sync-active-box').classList.toggle('hidden', !syncCode);
    document.getElementById('sync-setup-box').classList.toggle('hidden', Boolean(syncCode));
    if (syncCode) document.getElementById('active-sync-code-display').textContent = syncCode;
    document.getElementById('sync-modal').classList.add('open');
  }

  function switchTab(tab) {
    ['ledger', 'expense', 'mileage', 'manage'].forEach(function (t) {
      document.getElementById('tab-' + t).classList.toggle('hidden', t !== tab);
      document.getElementById('nav-' + t).classList.toggle('active', t === tab);
    });
    if (tab === 'ledger') renderLedger();
    if (tab === 'manage') renderManageLists();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function setDivision(formType, div) {
    if (formType === 'exp') {
      expDivision = div;
      document.getElementById('exp-div-rental').className = 'seg-btn' + (div === 'Rental' ? ' active-rental' : '');
      document.getElementById('exp-div-const').className = 'seg-btn' + (div === 'Construction' ? ' active-const' : '');
      document.getElementById('sched-e-tax-wrap').classList.toggle('hidden', div !== 'Rental');
    } else {
      mileDivision = div;
      document.getElementById('mile-div-rental').className = 'seg-btn' + (div === 'Rental' ? ' active-rental' : '');
      document.getElementById('mile-div-const').className = 'seg-btn' + (div === 'Construction' ? ' active-const' : '');
    }
  }

  function setTaxTreatment(mode) {
    expTaxTreatment = mode;
    document.getElementById('tax-repair-btn').className = 'seg-btn' + (mode === 'Repair' ? ' active-repair' : '');
    document.getElementById('tax-capex-btn').className = 'seg-btn' + (mode === 'Capital Improvement' ? ' active-capex' : '');
  }

  function checkVendor1099Hint() {
    var name = document.getElementById('exp-vendor').value.trim();
    var hintEl = document.getElementById('vendor-1099-hint');
    if (!name) { hintEl.textContent = ''; return; }
    var year = (document.getElementById('exp-date').value || todayISO()).slice(0, 4);
    var ytd = entries.filter(function (e) { return e.type === 'expense' && e.is1099 && e.date.startsWith(year) && e.vendor.toLowerCase() === name.toLowerCase(); }).reduce(function (s, e) { return s + Number(e.amount || 0); }, 0);
    hintEl.textContent = (ytd > 0 || document.getElementById('exp-is-1099').checked) ? (year + ' 1099 YTD: ' + formatMoney(ytd)) : '';
  }

  function handleReceiptFile(event) {
    var file = event.target.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function (e) {
      var img = new Image();
      img.onload = function () {
        var maxDim = 1100, w = img.width, h = img.height;
        if (w > maxDim || h > maxDim) {
          if (w > h) { h = Math.round((h * maxDim) / w); w = maxDim; }
          else { w = Math.round((w * maxDim) / h); h = maxDim; }
        }
        var canvas = document.createElement('canvas');
        canvas.width = w; canvas.height = h;
        var ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, w, h); ctx.drawImage(img, 0, 0, w, h);
        currentReceiptDataUrl = canvas.toDataURL('image/jpeg', 0.72);
        var thumb = document.getElementById('exp-receipt-thumb');
        thumb.src = currentReceiptDataUrl; thumb.classList.remove('hidden');
        document.getElementById('receipt-status-text').textContent = 'Receipt attached';
        document.getElementById('receipt-size-lbl').textContent = 'Compressed: ' + Math.round((currentReceiptDataUrl.length * 3) / 4 / 1024) + ' KB';
        document.getElementById('btn-clear-receipt').classList.remove('hidden');
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  }

  function clearReceiptDraft() {
    currentReceiptDataUrl = '';
    document.getElementById('exp-receipt-input').value = '';
    document.getElementById('exp-receipt-thumb').classList.add('hidden');
    document.getElementById('receipt-status-text').textContent = 'No receipt attached';
    document.getElementById('receipt-size-lbl').textContent = 'Auto-compressed JPEG';
    document.getElementById('btn-clear-receipt').classList.add('hidden');
  }

  function openReceiptModal(dataUrl, title) {
    if (!dataUrl) return;
    activeModalReceiptUrl = dataUrl;
    activeModalReceiptName = (title || 'receipt').replace(/[^a-z0-9_-]/gi, '_') + '.jpg';
    document.getElementById('receipt-modal-title').textContent = title || 'Receipt Photo';
    document.getElementById('receipt-modal-img').src = dataUrl;
    document.getElementById('receipt-modal').classList.add('open');
  }

  function recalcMileage(isManual) {
    if (isManual) manualRateOverride = true;
    var dateVal = document.getElementById('mile-date').value;
    if (!manualRateOverride) {
      var r = get2026IRSRate(dateVal);
      document.getElementById('mile-rate').value = r.toFixed(3);
      document.getElementById('mile-rate-note').textContent = dateVal >= '2026-07-01' ? 'IRS Jul–Dec 2026 Rate ($0.760/mi)' : 'IRS Jan–Jun 2026 Rate ($0.725/mi)';
    }
    var dist = parseFloat(document.getElementById('mile-dist').value) || 0;
    var rate = parseFloat(document.getElementById('mile-rate').value) || 0;
    document.getElementById('mile-deduction-preview').textContent = formatMoney(dist * rate);
  }

  function get1099Summary(year) {
    var map = {};
    entries.forEach(function (e) {
      if (e.type !== 'expense' || !e.is1099 || !e.date.startsWith(year)) return;
      var k = e.vendor.trim();
      if (!k) return;
      if (!map[k]) map[k] = { name: k, total: 0, count: 0 };
      map[k].total += Number(e.amount || 0);
      map[k].count += 1;
    });
    return Object.values(map).sort(function (a, b) { return b.total - a.total; });
  }

  function getFilteredEntries() {
    var q = document.getElementById('filter-search').value.trim().toLowerCase();
    var p = document.getElementById('filter-prop').value;
    var d = document.getElementById('filter-div').value;
    var m = document.getElementById('filter-month').value;
    return entries.filter(function (e) {
      if (p !== 'ALL' && e.property !== p) return false;
      if (d !== 'ALL' && e.division !== d) return false;
      if (m !== 'ALL' && !e.date.startsWith(m)) return false;
      if (q) {
        var hay = [e.vendor, e.category, e.notes, e.property, e.from, e.to, e.taxTreatment].filter(Boolean).join(' ').toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    }).sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : 0; });
  }

  function renderLedger() {
    var filtered = getFilteredEntries();
    var expTotal = 0, expCount = 0, mileTotal = 0, milesSum = 0, rentalTotal = 0, constTotal = 0, capexTotal = 0, receiptCount = 0;
    filtered.forEach(function (e) {
      var amt = Number(e.amount || 0);
      if (e.type === 'expense') {
        expTotal += amt; expCount++;
        if (e.hasReceipt || e.receiptDataUrl) receiptCount++;
        if (e.division === 'Rental' && e.taxTreatment === 'Capital Improvement') capexTotal += amt;
      } else { mileTotal += amt; milesSum += Number(e.miles || 0); }
      if (e.division === 'Rental') rentalTotal += amt; else constTotal += amt;
    });
    document.getElementById('kpi-exp').textContent = formatMoney(expTotal);
    document.getElementById('kpi-exp-count').textContent = expCount + ' expense' + (expCount === 1 ? '' : 's');
    document.getElementById('kpi-mile').textContent = formatMoney(mileTotal);
    document.getElementById('kpi-mile-sub').textContent = milesSum.toFixed(1) + ' mi logged';
    document.getElementById('kpi-rental').textContent = formatMoney(rentalTotal);
    document.getElementById('kpi-capex-sub').textContent = formatMoney(capexTotal) + ' CapEx';
    document.getElementById('kpi-const').textContent = formatMoney(constTotal);
    document.getElementById('kpi-receipt-sub').textContent = receiptCount + ' receipt' + (receiptCount === 1 ? '' : 's');

    var grand = rentalTotal + constTotal;
    var rPct = grand > 0 ? Math.round((rentalTotal / grand) * 100) : 50;
    var cPct = grand > 0 ? 100 - rPct : 50;
    document.getElementById('split-rental-lbl').textContent = 'Rentals (Sched E): ' + rPct + '%';
    document.getElementById('split-const-lbl').textContent = 'Construction (Sched C): ' + cPct + '%';
    document.getElementById('bar-rental').style.width = rPct + '%';
    document.getElementById('bar-const').style.width = cPct + '%';

    var year = String(new Date().getFullYear());
    var over = get1099Summary(year).filter(function (x) { return x.total >= 600; });
    var banner = document.getElementById('alert-1099');
    if (over.length > 0) {
      banner.classList.remove('hidden');
      document.getElementById('alert-1099-text').innerHTML = '<strong>' + year + ' 1099-NEC Alert:</strong> ' + escapeHTML(over.map(function (x) { return x.name + ' (' + formatMoney(x.total) + ')'; }).join(', ')) + ' reached $600+.';
    } else { banner.classList.add('hidden'); }

    var listEl = document.getElementById('ledger-list');
    if (!filtered.length) {
      listEl.innerHTML = '<div class="empty-state">No entries match your filter yet.<br>Tap <strong>+ Expense</strong> or <strong>+ Mileage</strong> below to log your first item for Ohvertime Properties LLC.</div>';
      return;
    }
    listEl.innerHTML = filtered.map(function (e) {
      var divBadge = e.division === 'Rental' ? '<span class="badge b-rental">Sched E</span>' : '<span class="badge b-const">Sched C</span>';
      var typeBadge = e.type === 'mileage' ? '<span class="badge b-mile">' + Number(e.miles).toFixed(1) + ' mi</span>' : '<span class="badge b-prop">' + escapeHTML(e.category) + '</span>';
      var capexBadge = (e.type === 'expense' && e.division === 'Rental' && e.taxTreatment === 'Capital Improvement') ? '<span class="badge b-capex">CapEx 27.5-Yr</span>' : '';
      var badge1099 = (e.type === 'expense' && e.is1099) ? '<span class="badge b-1099">1099</span>' : '';
      var title = e.type === 'mileage' ? escapeHTML(e.from) + ' &rarr; ' + escapeHTML(e.to) : escapeHTML(e.vendor);
      var subRight = e.type === 'mileage' ? '@ $' + Number(e.rate).toFixed(3) + '/mi' : escapeHTML(e.payment || '');
      var receiptBtn = (e.type === 'expense' && (e.hasReceipt || e.receiptDataUrl)) ? '<button type="button" class="chip-action receipt" data-action="receipt" data-id="' + escapeHTML(e.id) + '">&#128247; View Receipt</button>' : '';
      return '<div class="entry-item"><div class="entry-main"><div class="badges">' + divBadge + typeBadge + capexBadge + badge1099 + '<span class="badge b-prop">' + escapeHTML(e.property) + '</span></div>' +
        '<div class="entry-title">' + title + '</div><div class="entry-meta">' + e.date + (e.notes ? ' &bull; ' + escapeHTML(e.notes) : '') + '</div>' +
        '<div class="entry-actions">' + receiptBtn + '<button type="button" class="chip-action" data-action="edit" data-id="' + escapeHTML(e.id) + '">Edit</button></div></div>' +
        '<div class="entry-right"><div class="entry-amount">' + formatMoney(e.amount) + '</div><div class="entry-sub">' + subRight + '</div>' +
        '<button type="button" class="btn-del" data-action="delete" data-id="' + escapeHTML(e.id) + '">Delete</button></div></div>';
    }).join('');
  }

  function refreshAllUI() {
    var opts = properties.map(function (p) { return '<option value="' + escapeHTML(p) + '">' + escapeHTML(p) + '</option>'; }).join('');
    var filterSel = document.getElementById('filter-prop');
    var prevFilter = filterSel.value;
    document.getElementById('exp-prop').innerHTML = opts;
    document.getElementById('mile-prop').innerHTML = opts;
    document.getElementById('edit-prop').innerHTML = opts;
    filterSel.innerHTML = '<option value="ALL">All Properties / Jobs</option>' + opts;
    if (properties.includes(prevFilter)) filterSel.value = prevFilter;

    document.getElementById('exp-vendor-select').innerHTML = '<option value="">Saved vendors...</option>' + vendors.map(function (v) { return '<option value="' + escapeHTML(v) + '">' + escapeHTML(v) + '</option>'; }).join('');

    var mSel = document.getElementById('filter-month');
    var prevM = mSel.value;
    var months = Array.from(new Set(entries.map(function (e) { return e.date.slice(0, 7); }))).sort().reverse();
    mSel.innerHTML = '<option value="ALL">All Months</option>' + months.map(function (m) { return '<option value="' + m + '">' + m + '</option>'; }).join('');
    if (months.includes(prevM)) mSel.value = prevM;

    document.getElementById('route-preset-strip').innerHTML = routes.length
      ? routes.map(function (r) { return '<button type="button" class="preset-chip" data-route-id="' + escapeHTML(r.id) + '">&#128663; ' + escapeHTML(r.label) + ' (' + Number(r.miles).toFixed(1) + ' mi)</button>'; }).join('')
      : '<span style="font-size:0.75rem;color:var(--muted);">No saved presets yet</span>';

    renderLedger();
    renderManageLists();
  }

  function renderManageLists() {
    document.getElementById('prop-count-lbl').textContent = properties.length + ' saved';
    document.getElementById('prop-list').innerHTML = properties.map(function (p, i) { return '<div class="prop-row"><span>' + escapeHTML(p) + '</span><button type="button" class="btn-del" data-del-prop="' + i + '" style="margin-top:0">Remove</button></div>'; }).join('');
    document.getElementById('route-count-lbl').textContent = routes.length + ' saved';
    document.getElementById('route-manage-list').innerHTML = routes.length
      ? routes.map(function (r) { return '<div class="prop-row"><div><strong>' + escapeHTML(r.label) + '</strong><div style="font-size:0.74rem;color:var(--muted);">' + escapeHTML(r.from) + ' &rarr; ' + escapeHTML(r.to) + ' (' + Number(r.miles).toFixed(1) + ' mi)</div></div><button type="button" class="btn-del" data-del-route="' + escapeHTML(r.id) + '" style="margin-top:0">Remove</button></div>'; }).join('')
      : '<div style="font-size:0.8rem;color:var(--muted);">No saved routes yet.</div>';
    document.getElementById('vendor-count-lbl').textContent = vendors.length + ' saved';
    document.getElementById('vendor-list').innerHTML = vendors.map(function (v, i) { return '<div class="prop-row"><span>' + escapeHTML(v) + '</span><button type="button" class="btn-del" data-del-vendor="' + i + '" style="margin-top:0">Remove</button></div>'; }).join('');
  }

  async function exportCSV() {
    var rows = getFilteredEntries();
    if (!rows.length) { showToast('No entries to export', true); return; }
    var headers = ['Company', 'Date', 'Entry Type', 'Tax Division', 'Sched E Treatment', 'Property / Job', 'Vendor / Route', 'Category', '1099-NEC Eligible', 'Receipt Attached', 'Payment Method', 'Miles', 'IRS Rate ($/mi)', 'Deductible Amount ($)', 'Notes'];
    var csvLines = [headers.join(',')];
    rows.forEach(function (e) {
      var cols = [
        'Ohvertime Properties LLC', e.date, e.type === 'mileage' ? 'Mileage' : 'Expense',
        e.division === 'Rental' ? 'Rental (Schedule E)' : 'Construction (Schedule C)',
        e.type === 'expense' && e.division === 'Rental' ? (e.taxTreatment || 'Repair') : '',
        e.property, e.type === 'mileage' ? (e.from + ' -> ' + e.to) : e.vendor,
        e.type === 'mileage' ? 'Business Mileage' : e.category,
        e.type === 'expense' && e.is1099 ? 'Yes' : 'No',
        e.type === 'expense' && (e.hasReceipt || e.receiptDataUrl) ? 'Yes' : 'No',
        e.type === 'mileage' ? 'Standard Mileage' : (e.payment || ''),
        e.type === 'mileage' ? Number(e.miles).toFixed(1) : '',
        e.type === 'mileage' ? Number(e.rate).toFixed(3) : '',
        Number(e.amount).toFixed(2), e.notes || ''
      ].map(function (v) { return '"' + String(v).replace(/"/g, '""') + '"'; });
      csvLines.push(cols.join(','));
    });
    var filename = 'Ohvertime_Properties_Tax_Ledger_' + todayISO() + '.csv';
    var blob = new Blob([csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    var file = new File([blob], filename, { type: 'text/csv' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ title: 'Ohvertime Properties LLC Tax Ledger', files: [file] }); return; } catch (err) {}
    }
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a'); a.href = url; a.download = filename; a.click(); URL.revokeObjectURL(url);
    showToast('Tax CSV exported');
  }

  var CRC_TABLE = (function () {
    var t = new Uint32Array(256);
    for (var i = 0; i < 256; i++) {
      var c = i;
      for (var k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
      t[i] = c;
    }
    return t;
  })();

  function buildZipBlob(files) {
    var encoder = new TextEncoder(), localParts = [], centralParts = [], offset = 0;
    files.forEach(function (f) {
      var nameBytes = encoder.encode(f.name), data = f.data, crc = 0 ^ (-1);
      for (var i = 0; i < data.length; i++) crc = (crc >>> 8) ^ CRC_TABLE[(crc ^ data[i]) & 0xff];
      crc = (crc ^ (-1)) >>> 0;
      var lh = new Uint8Array(30 + nameBytes.length), lv = new DataView(lh.buffer);
      lv.setUint32(0, 0x04034b50, true); lv.setUint16(4, 20, true); lv.setUint32(14, crc, true);
      lv.setUint32(18, data.length, true); lv.setUint32(22, data.length, true); lv.setUint16(26, nameBytes.length, true);
      lh.set(nameBytes, 30); localParts.push(lh, data);
      var ch = new Uint8Array(46 + nameBytes.length), cv = new DataView(ch.buffer);
      cv.setUint32(0, 0x02014b50, true); cv.setUint16(4, 20, true); cv.setUint16(6, 20, true); cv.setUint32(16, crc, true);
      cv.setUint32(20, data.length, true); cv.setUint32(24, data.length, true); cv.setUint16(28, nameBytes.length, true); cv.setUint32(42, offset, true);
      ch.set(nameBytes, 46); centralParts.push(ch); offset += lh.length + data.length;
    });
    var centralSize = centralParts.reduce(function (s, p) { return s + p.length; }, 0);
    var eocd = new Uint8Array(22), ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054b50, true); ev.setUint16(8, files.length, true); ev.setUint16(10, files.length, true); ev.setUint32(12, centralSize, true); ev.setUint32(16, offset, true);
    return new Blob(localParts.concat(centralParts, [eocd]), { type: 'application/zip' });
  }

  async function exportReceiptsZip() {
    var filtered = getFilteredEntries().filter(function (e) { return e.type === 'expense' && (e.hasReceipt || e.receiptDataUrl); });
    if (!filtered.length) { showToast('No receipt photos in current filter', true); return; }
    var zipFiles = [], indexRows = [];
    for (var idx = 0; idx < filtered.length; idx++) {
      var e = filtered[idx];
      var dataUrl = await idbGetReceipt(e.id);
      if (!dataUrl) continue;
      var bin = atob(dataUrl.split(',')[1]), arr = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
      var fname = 'receipts/' + e.date + '_' + e.vendor.replace(/[^a-z0-9]+/gi, '_') + '_' + Number(e.amount).toFixed(2) + '_' + (idx + 1) + '.jpg';
      zipFiles.push({ name: fname, data: arr });
      indexRows.push('<tr><td>' + e.date + '</td><td>' + escapeHTML(e.vendor) + '</td><td>' + escapeHTML(e.property) + '</td><td>' + formatMoney(e.amount) + '</td><td>' + fname + '</td></tr>');
    }
    if (!zipFiles.length) { showToast('No local receipt images available', true); return; }
    var html = '<!DOCTYPE html><html><head><meta charset="utf-8"><title>Receipt Index</title><style>body{font-family:sans-serif;padding:20px;}table{width:100%;border-collapse:collapse;}th,td{border:1px solid #ccc;padding:7px;text-align:left;font-size:13px;}</style></head><body><h2>Ohvertime Properties LLC — Receipt Index (' + todayISO() + ')</h2><table><thead><tr><th>Date</th><th>Vendor</th><th>Property/Job</th><th>Amount</th><th>File</th></tr></thead><tbody>' + indexRows.join('') + '</tbody></table></body></html>';
    zipFiles.unshift({ name: 'Receipt_Index.html', data: new TextEncoder().encode(html) });
    var blob = buildZipBlob(zipFiles), filename = 'Ohvertime_Receipts_' + todayISO() + '.zip';
    var file = new File([blob], filename, { type: 'application/zip' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ title: 'Ohvertime Receipts ZIP', files: [file] }); return; } catch (err) {}
    }
    var url = URL.createObjectURL(blob), a = document.createElement('a'); a.href = url; a.download = filename; a.click(); URL.revokeObjectURL(url);
    showToast('Exported ' + (zipFiles.length - 1) + ' receipts in ZIP');
  }

  function bindAllEvents() {
    document.getElementById('header-sync-pill').addEventListener('click', openSyncModal);
    document.getElementById('btn-top-sync').addEventListener('click', openSyncModal);
    document.getElementById('btn-top-zip').addEventListener('click', exportReceiptsZip);
    document.getElementById('btn-top-csv').addEventListener('click', exportCSV);
    document.getElementById('btn-open-1099').addEventListener('click', function () {
      var year = String(new Date().getFullYear()), list = get1099Summary(year), el = document.getElementById('list-1099');
      el.innerHTML = !list.length ? '<div class="empty-state">No subcontractor / 1099-NEC payments logged for ' + year + '.</div>' : list.map(function (s) {
        var req = s.total >= 600;
        return '<div class="prop-row"><div><strong>' + escapeHTML(s.name) + '</strong><div style="font-size:0.74rem;color:var(--muted);">' + s.count + ' payments in ' + year + '</div></div><div style="text-align:right;"><div style="font-weight:800;color:' + (req ? '#fca5a5' : 'var(--text)') + ';">' + formatMoney(s.total) + '</div><span class="badge ' + (req ? 'b-1099' : 'b-prop') + '">' + (req ? '1099-NEC Required' : formatMoney(600 - s.total) + ' to $600') + '</span></div></div>';
      }).join('');
      document.getElementById('modal-1099').classList.add('open');
    });

    document.getElementById('nav-ledger').addEventListener('click', function () { switchTab('ledger'); });
    document.getElementById('nav-expense').addEventListener('click', function () { switchTab('expense'); });
    document.getElementById('nav-mileage').addEventListener('click', function () { switchTab('mileage'); });
    document.getElementById('nav-manage').addEventListener('click', function () { switchTab('manage'); });

    document.getElementById('filter-search').addEventListener('input', renderLedger);
    document.getElementById('filter-prop').addEventListener('change', renderLedger);
    document.getElementById('filter-div').addEventListener('change', renderLedger);
    document.getElementById('filter-month').addEventListener('change', renderLedger);

    document.getElementById('ledger-list').addEventListener('click', async function (e) {
      var btn = e.target.closest('button[data-action]');
      if (!btn) return;
      var action = btn.getAttribute('data-action'), id = btn.getAttribute('data-id');
      if (action === 'receipt') {
        var entry = entries.find(function (x) { return x.id === id; });
        var dataUrl = await idbGetReceipt(id);
        if (!dataUrl) { showToast('Receipt photo not found locally', true); return; }
        openReceiptModal(dataUrl, entry ? (entry.vendor + ' (' + entry.date + ')') : 'Receipt Photo');
      } else if (action === 'edit') {
        var item = entries.find(function (x) { return x.id === id; });
        if (!item) return;
        document.getElementById('edit-id').value = item.id;
        document.getElementById('edit-date').value = item.date;
        document.getElementById('edit-div').value = item.division;
        document.getElementById('edit-prop').value = item.property;
        document.getElementById('edit-notes').value = item.notes || '';
        var isExp = item.type === 'expense';
        document.getElementById('edit-expense-fields').classList.toggle('hidden', !isExp);
        document.getElementById('edit-mileage-fields').classList.toggle('hidden', isExp);
        if (isExp) {
          document.getElementById('edit-amount').value = item.amount;
          document.getElementById('edit-vendor').value = item.vendor;
          document.getElementById('edit-cat').value = item.category;
          document.getElementById('edit-tax-treatment').value = item.taxTreatment || 'Repair';
          document.getElementById('edit-is-1099').checked = Boolean(item.is1099);
        } else {
          document.getElementById('edit-from').value = item.from;
          document.getElementById('edit-to').value = item.to;
          document.getElementById('edit-miles').value = item.miles;
          document.getElementById('edit-rate').value = item.rate;
        }
        document.getElementById('edit-modal').classList.add('open');
      } else if (action === 'delete') {
        if (!confirm('Delete this entry and any attached receipt?')) return;
        entries = entries.filter(function (x) { return x.id !== id; });
        await idbDeleteEntry(id);
        if (syncCode) pushToCloud(null, id);
        refreshAllUI();
        showToast('Entry deleted');
      }
    });

    document.getElementById('exp-div-rental').addEventListener('click', function () { setDivision('exp', 'Rental'); });
    document.getElementById('exp-div-const').addEventListener('click', function () { setDivision('exp', 'Construction'); });
    document.getElementById('btn-exp-add-prop').addEventListener('click', function () { switchTab('manage'); });
    document.getElementById('exp-vendor-select').addEventListener('change', function () { if (this.value) { document.getElementById('exp-vendor').value = this.value; checkVendor1099Hint(); } });
    document.getElementById('exp-vendor').addEventListener('input', checkVendor1099Hint);
    document.getElementById('exp-cat').addEventListener('change', function () { if (this.value === 'Subcontractors / Labor') { document.getElementById('exp-is-1099').checked = true; checkVendor1099Hint(); } });
    document.getElementById('tax-repair-btn').addEventListener('click', function () { setTaxTreatment('Repair'); });
    document.getElementById('tax-capex-btn').addEventListener('click', function () { setTaxTreatment('Capital Improvement'); });
    document.getElementById('exp-is-1099').addEventListener('change', checkVendor1099Hint);
    document.getElementById('btn-snap-receipt').addEventListener('click', function () { document.getElementById('exp-receipt-input').click(); });
    document.getElementById('exp-receipt-input').addEventListener('change', handleReceiptFile);
    document.getElementById('exp-receipt-thumb').addEventListener('click', function () { openReceiptModal(currentReceiptDataUrl, 'New Receipt Preview'); });
    document.getElementById('btn-clear-receipt').addEventListener('click', clearReceiptDraft);

    document.getElementById('expense-form').addEventListener('submit', async function (e) {
      e.preventDefault();
      var vendorName = document.getElementById('exp-vendor').value.trim();
      var cat = document.getElementById('exp-cat').value;
      var is1099 = document.getElementById('exp-is-1099').checked || cat === 'Subcontractors / Labor';
      var entryId = 'exp_' + Date.now(), hasReceipt = Boolean(currentReceiptDataUrl);
      if (hasReceipt) await idbPutReceipt(entryId, currentReceiptDataUrl);
      var entry = {
        id: entryId, type: 'expense', division: expDivision, date: document.getElementById('exp-date').value,
        amount: parseFloat(document.getElementById('exp-amount').value), property: document.getElementById('exp-prop').value,
        vendor: vendorName, category: cat, payment: document.getElementById('exp-pay').value,
        taxTreatment: expDivision === 'Rental' ? expTaxTreatment : 'Business Expense',
        is1099: is1099, hasReceipt: hasReceipt, notes: document.getElementById('exp-notes').value.trim()
      };
      entries.unshift(entry);
      await idbPutEntry(entry);
      if (vendorName && !vendors.some(function (v) { return v.toLowerCase() === vendorName.toLowerCase(); })) {
        vendors.push(vendorName); vendors.sort(function (a, b) { return a.localeCompare(b); });
        await persistMetaToIDB(false);
      }
      if (syncCode) pushToCloud(hasReceipt ? entryId : null);
      document.getElementById('exp-amount').value = '';
      document.getElementById('exp-notes').value = '';
      document.getElementById('exp-is-1099').checked = false;
      clearReceiptDraft(); setTaxTreatment('Repair'); refreshAllUI();
      showToast(hasReceipt ? 'Expense + Receipt saved' : 'Expense saved');
      switchTab('ledger');
    });

    document.getElementById('route-preset-strip').addEventListener('click', function (e) {
      var chip = e.target.closest('button[data-route-id]');
      if (!chip) return;
      var r = routes.find(function (x) { return x.id === chip.getAttribute('data-route-id'); });
      if (!r) return;
      setDivision('mile', r.division || 'Rental');
      if (properties.includes(r.property)) document.getElementById('mile-prop').value = r.property;
      document.getElementById('mile-from').value = r.from;
      document.getElementById('mile-to').value = r.to;
      document.getElementById('mile-dist').value = r.miles;
      document.getElementById('mile-purpose').value = r.purpose || '';
      document.getElementById('mile-odo-start').value = '';
      document.getElementById('mile-odo-end').value = '';
      recalcMileage(); showToast('Loaded: ' + r.label);
    });

    document.getElementById('mile-div-rental').addEventListener('click', function () { setDivision('mile', 'Rental'); });
    document.getElementById('mile-div-const').addEventListener('click', function () { setDivision('mile', 'Construction'); });
    document.getElementById('mile-date').addEventListener('change', function () { recalcMileage(); });
    document.getElementById('mile-odo-start').addEventListener('input', function () {
      var s = parseFloat(this.value), end = parseFloat(document.getElementById('mile-odo-end').value);
      if (!isNaN(s) && !isNaN(end) && end > s) document.getElementById('mile-dist').value = (end - s).toFixed(1);
      recalcMileage();
    });
    document.getElementById('mile-odo-end').addEventListener('input', function () {
      var s = parseFloat(document.getElementById('mile-odo-start').value), end = parseFloat(this.value);
      if (!isNaN(s) && !isNaN(end) && end > s) document.getElementById('mile-dist').value = (end - s).toFixed(1);
      recalcMileage();
    });
    document.getElementById('mile-dist').addEventListener('input', function () { recalcMileage(); });
    document.getElementById('mile-rate').addEventListener('input', function () { recalcMileage(true); });

    document.getElementById('btn-save-route-preset').addEventListener('click', async function () {
      var from = document.getElementById('mile-from').value.trim(), to = document.getElementById('mile-to').value.trim(), miles = parseFloat(document.getElementById('mile-dist').value);
      if (!from || !to || !miles || miles <= 0) { showToast('Enter From, To, and Miles first', true); return; }
      var label = prompt('Name for this 1-Tap Route Preset:', from.split(',')[0] + ' -> ' + to.split(',')[0]);
      if (!label) return;
      routes.push({ id: 'rt_' + Date.now(), label: label.trim(), division: mileDivision, property: document.getElementById('mile-prop').value, from: from, to: to, miles: miles, purpose: document.getElementById('mile-purpose').value.trim() });
      await persistMetaToIDB(); refreshAllUI(); showToast('Route preset saved');
    });

    document.getElementById('mileage-form').addEventListener('submit', async function (e) {
      e.preventDefault();
      var dist = parseFloat(document.getElementById('mile-dist').value), rate = parseFloat(document.getElementById('mile-rate').value);
      var entry = {
        id: 'mile_' + Date.now(), type: 'mileage', division: mileDivision, date: document.getElementById('mile-date').value,
        property: document.getElementById('mile-prop').value, from: document.getElementById('mile-from').value.trim(),
        to: document.getElementById('mile-to').value.trim(), miles: dist, rate: rate, amount: Number((dist * rate).toFixed(2)),
        notes: document.getElementById('mile-purpose').value.trim()
      };
      entries.unshift(entry); await idbPutEntry(entry);
      if (syncCode) scheduleCloudSync();
      document.getElementById('mile-dist').value = ''; document.getElementById('mile-odo-start').value = ''; document.getElementById('mile-odo-end').value = ''; document.getElementById('mile-purpose').value = '';
      recalcMileage(); refreshAllUI(); showToast('Saved ' + dist.toFixed(1) + ' mi (' + formatMoney(entry.amount) + ')'); switchTab('ledger');
    });

    document.getElementById('btn-add-prop').addEventListener('click', async function () {
      var inp = document.getElementById('new-prop-name'), val = inp.value.trim();
      if (!val) return;
      if (!properties.includes(val)) { properties.push(val); await persistMetaToIDB(); }
      inp.value = ''; refreshAllUI(); showToast('Property / Job added');
    });
    document.getElementById('prop-list').addEventListener('click', async function (e) {
      var btn = e.target.closest('button[data-del-prop]');
      if (!btn) return;
      if (properties.length <= 1) { showToast('Keep at least one property/job', true); return; }
      properties.splice(parseInt(btn.getAttribute('data-del-prop'), 10), 1); await persistMetaToIDB(); refreshAllUI();
    });
    document.getElementById('route-manage-list').addEventListener('click', async function (e) {
      var btn = e.target.closest('button[data-del-route]');
      if (!btn) return;
      routes = routes.filter(function (r) { return r.id !== btn.getAttribute('data-del-route'); }); await persistMetaToIDB(); refreshAllUI();
    });
    document.getElementById('btn-add-vendor').addEventListener('click', async function () {
      var inp = document.getElementById('new-vendor-name'), val = inp.value.trim();
      if (!val) return;
      if (!vendors.some(function (v) { return v.toLowerCase() === val.toLowerCase(); })) { vendors.push(val); vendors.sort(function (a, b) { return a.localeCompare(b); }); await persistMetaToIDB(); }
      inp.value = ''; refreshAllUI(); showToast('Vendor saved');
    });
    document.getElementById('vendor-list').addEventListener('click', async function (e) {
      var btn = e.target.closest('button[data-del-vendor]');
      if (!btn) return;
      vendors.splice(parseInt(btn.getAttribute('data-del-vendor'), 10), 1); await persistMetaToIDB(); refreshAllUI();
    });

    document.getElementById('btn-mng-csv').addEventListener('click', exportCSV);
    document.getElementById('btn-mng-zip').addEventListener('click', exportReceiptsZip);
    document.getElementById('btn-mng-print').addEventListener('click', async function () {
      var filtered = getFilteredEntries().filter(function (e) { return e.type === 'expense' && (e.hasReceipt || e.receiptDataUrl); });
      if (!filtered.length) { showToast('No receipt photos to print', true); return; }
      var cards = [];
      for (var i = 0; i < filtered.length; i++) {
        var e = filtered[i], d = await idbGetReceipt(e.id);
        if (d) cards.push('<div style="border:1px solid #cbd5e1;border-radius:8px;padding:12px;margin-bottom:16px;page-break-inside:avoid;"><div style="font-weight:700;">' + escapeHTML(e.vendor) + ' &mdash; ' + formatMoney(e.amount) + '</div><div style="font-size:12px;color:#475569;margin-bottom:8px;">' + e.date + ' | ' + escapeHTML(e.property) + '</div><img src="' + d + '" style="max-width:100%;max-height:420px;" /></div>');
      }
      var win = window.open('', '_blank');
      if (!win) { showToast('Allow pop-ups to print', true); return; }
      win.document.write('<!DOCTYPE html><html><body style="font-family:sans-serif;max-width:760px;margin:20px auto;"><h2>Ohvertime Properties LLC — Receipt Packet (' + todayISO() + ')</h2>' + cards.join('') + '<script>window.onload=function(){window.print();}<\/script></body></html>');
      win.document.close();
    });
    document.getElementById('btn-mng-1099').addEventListener('click', function () { document.getElementById('btn-open-1099').click(); });
    document.getElementById('btn-mng-sync').addEventListener('click', openSyncModal);
    document.getElementById('btn-mng-json').addEventListener('click', async function () {
      var allReceipts = await idbGetAllReceiptsMap();
      var blob = new Blob([JSON.stringify({ company: 'Ohvertime Properties LLC', exportedAt: new Date().toISOString(), properties: properties, vendors: vendors, routes: routes, entries: entries, receipts: allReceipts }, null, 2)], { type: 'application/json' });
      var url = URL.createObjectURL(blob), a = document.createElement('a'); a.href = url; a.download = 'ohvertime_full_backup_' + todayISO() + '.json'; a.click(); URL.revokeObjectURL(url);
      showToast('Full JSON backup saved');
    });
    document.getElementById('input-import-json').addEventListener('change', function (event) {
      var file = event.target.files[0];
      if (!file) return;
      var reader = new FileReader();
      reader.onload = async function (e) {
        try {
          var data = JSON.parse(e.target.result);
          if (Array.isArray(data.properties) && data.properties.length) properties = data.properties;
          if (Array.isArray(data.vendors)) vendors = data.vendors;
          if (Array.isArray(data.routes)) routes = data.routes;
          if (data.receipts) { var ks = Object.keys(data.receipts); for (var k = 0; k < ks.length; k++) await idbPutReceipt(ks[k], data.receipts[ks[k]]); }
          if (Array.isArray(data.entries)) { entries = data.entries; await idbReplaceAllEntries(entries); }
          await persistMetaToIDB(); refreshAllUI(); showToast('Backup restored');
        } catch (err) { showToast('Invalid JSON backup file', true); }
      };
      reader.readAsText(file);
    });

    document.getElementById('sync-modal').addEventListener('click', function (e) { if (e.target === this) this.classList.remove('open'); });
    document.getElementById('btn-close-sync').addEventListener('click', function () { document.getElementById('sync-modal').classList.remove('open'); });
    document.getElementById('btn-sync-now').addEventListener('click', async function () { await pullFromCloud(syncCode, true); await pushToCloud(); updateStorageStats(); showToast('Cloud Sync Complete'); });
    document.getElementById('btn-copy-sync').addEventListener('click', function () { if (syncCode && navigator.clipboard) navigator.clipboard.writeText(syncCode); showToast('Copied ' + syncCode); });
    document.getElementById('btn-disconnect-sync').addEventListener('click', function () {
      if (!confirm('Disconnect Cloud Sync on this device? Local data stays in IndexedDB.')) return;
      syncCode = ''; safeStorage.remove(SYNC_CODE_KEY); updateSyncHeaderUI(); openSyncModal(); showToast('Disconnected');
    });
    document.getElementById('btn-create-sync').addEventListener('click', async function () {
      var chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', rand = '';
      for (var i = 0; i < 4; i++) rand += chars[Math.floor(Math.random() * chars.length)];
      syncCode = 'OHV-2026-' + rand; safeStorage.set(SYNC_CODE_KEY, syncCode);
      await pushToCloud();
      var allRecs = await idbGetAllReceiptsMap(), keys = Object.keys(allRecs);
      for (var k = 0; k < keys.length; k++) await pushToCloud(keys[k]);
      openSyncModal(); showToast('Sync Code Created: ' + syncCode);
    });
    document.getElementById('btn-join-sync').addEventListener('click', async function () {
      var raw = document.getElementById('join-sync-input').value.trim().toUpperCase();
      if (!raw || raw.length < 6) { showToast('Enter a valid Sync Code', true); return; }
      syncCode = raw; safeStorage.set(SYNC_CODE_KEY, syncCode);
      if (await pullFromCloud(syncCode, false)) openSyncModal();
    });

    document.getElementById('receipt-modal').addEventListener('click', function (e) { if (e.target === this) this.classList.remove('open'); });
    document.getElementById('btn-close-receipt').addEventListener('click', function () { document.getElementById('receipt-modal').classList.remove('open'); });
    document.getElementById('btn-download-receipt').addEventListener('click', function () {
      if (!activeModalReceiptUrl) return;
      var a = document.createElement('a'); a.href = activeModalReceiptUrl; a.download = activeModalReceiptName; a.click();
    });

    document.getElementById('modal-1099').addEventListener('click', function (e) { if (e.target === this) this.classList.remove('open'); });
    document.getElementById('btn-close-1099').addEventListener('click', function () { document.getElementById('modal-1099').classList.remove('open'); });

    document.getElementById('edit-modal').addEventListener('click', function (e) { if (e.target === this) this.classList.remove('open'); });
    document.getElementById('btn-close-edit').addEventListener('click', function () { document.getElementById('edit-modal').classList.remove('open'); });
    document.getElementById('edit-form').addEventListener('submit', async function (e) {
      e.preventDefault();
      var item = entries.find(function (x) { return x.id === document.getElementById('edit-id').value; });
      if (!item) return;
      item.date = document.getElementById('edit-date').value;
      item.division = document.getElementById('edit-div').value;
      item.property = document.getElementById('edit-prop').value;
      item.notes = document.getElementById('edit-notes').value.trim();
      if (item.type === 'expense') {
        item.amount = parseFloat(document.getElementById('edit-amount').value);
        item.vendor = document.getElementById('edit-vendor').value.trim();
        item.category = document.getElementById('edit-cat').value;
        item.taxTreatment = item.division === 'Rental' ? document.getElementById('edit-tax-treatment').value : 'Business Expense';
        item.is1099 = document.getElementById('edit-is-1099').checked || item.category === 'Subcontractors / Labor';
      } else {
        item.from = document.getElementById('edit-from').value.trim();
        item.to = document.getElementById('edit-to').value.trim();
        item.miles = parseFloat(document.getElementById('edit-miles').value);
        item.rate = parseFloat(document.getElementById('edit-rate').value);
        item.amount = Number((item.miles * item.rate).toFixed(2));
      }
      await idbPutEntry(item);
      if (syncCode) scheduleCloudSync();
      document.getElementById('edit-modal').classList.remove('open');
      refreshAllUI(); showToast('Entry updated');
    });
  }

  (async function init() {
    bindAllEvents();
    document.getElementById('exp-date').value = todayISO();
    document.getElementById('mile-date').value = todayISO();
    recalcMileage();
    await openLedgerDB();
    if (navigator.storage && navigator.storage.persist) {
      try { await navigator.storage.persist(); } catch (e) {}
    }
    await migrateFromLegacyStorage();
    await loadAllFromIDB();
    refreshAllUI();
    updateSyncHeaderUI();
    if (syncCode) pullFromCloud(syncCode, true);
  })();
})();
