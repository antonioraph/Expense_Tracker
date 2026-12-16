window.OHV = window.OHV || {};

(function (OHV) {
  // 1. OHV Home-Screen Icon & Web App Manifest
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

  // 2. Safe localStorage Fallback
  var memFallback = {};
  OHV.safeStorage = {
    get: function (k) { try { return window.localStorage.getItem(k); } catch (e) { return memFallback[k] || null; } },
    set: function (k, v) { try { window.localStorage.setItem(k, v); } catch (e) { memFallback[k] = v; } },
    remove: function (k) { try { window.localStorage.removeItem(k); } catch (e) { delete memFallback[k]; } }
  };

  // 3. IndexedDB Engine (OhvertimeLedgerDB)
  var dbInstance = null;
  OHV.idbAvailable = true;
  var memStore = { meta: {}, entries: {}, receipts: {} };

  OHV.openDB = function () {
    return new Promise(function (resolve) {
      if (!window.indexedDB) { OHV.idbAvailable = false; return resolve(null); }
      try {
        var req = indexedDB.open('OhvertimeLedgerDB', 1);
        req.onupgradeneeded = function (e) {
          var db = e.target.result;
          if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta');
          if (!db.objectStoreNames.contains('entries')) db.createObjectStore('entries', { keyPath: 'id' });
          if (!db.objectStoreNames.contains('receipts')) db.createObjectStore('receipts');
        };
        req.onsuccess = function (e) { dbInstance = e.target.result; resolve(dbInstance); };
        req.onerror = function () { OHV.idbAvailable = false; resolve(null); };
      } catch (err) { OHV.idbAvailable = false; resolve(null); }
    });
  };

  OHV.getMeta = function (key) {
    return new Promise(function (resolve) {
      if (!dbInstance) return resolve(memStore.meta[key]);
      var tx = dbInstance.transaction('meta', 'readonly');
      var req = tx.objectStore('meta').get(key);
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { resolve(undefined); };
    });
  };

  OHV.setMeta = function (key, val) {
    return new Promise(function (resolve) {
      memStore.meta[key] = val;
      if (!dbInstance) return resolve();
      var tx = dbInstance.transaction('meta', 'readwrite');
      tx.objectStore('meta').put(val, key);
      tx.oncomplete = function () { resolve(); };
      tx.onerror = function () { resolve(); };
    });
  };

  OHV.getAllEntries = function () {
    return new Promise(function (resolve) {
      if (!dbInstance) return resolve(Object.values(memStore.entries));
      var tx = dbInstance.transaction('entries', 'readonly');
      var req = tx.objectStore('entries').getAll();
      req.onsuccess = function () { resolve(req.result || []); };
      req.onerror = function () { resolve([]); };
    });
  };

  OHV.putEntry = function (entry) {
    return new Promise(function (resolve) {
      memStore.entries[entry.id] = entry;
      if (!dbInstance) return resolve();
      var tx = dbInstance.transaction('entries', 'readwrite');
      tx.objectStore('entries').put(entry);
      tx.oncomplete = function () { resolve(); };
      tx.onerror = function () { resolve(); };
    });
  };

  OHV.deleteEntry = function (id) {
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
  };

  OHV.replaceAllEntries = function (list) {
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
  };

  OHV.putReceipt = function (id, dataUrl) {
    return new Promise(function (resolve) {
      memStore.receipts[id] = dataUrl;
      if (!dbInstance) return resolve();
      var tx = dbInstance.transaction('receipts', 'readwrite');
      tx.objectStore('receipts').put(dataUrl, id);
      tx.oncomplete = function () { resolve(); };
      tx.onerror = function () { resolve(); };
    });
  };

  OHV.getReceipt = function (id) {
    return new Promise(function (resolve) {
      if (memStore.receipts[id]) return resolve(memStore.receipts[id]);
      if (!dbInstance) return resolve(null);
      var tx = dbInstance.transaction('receipts', 'readonly');
      var req = tx.objectStore('receipts').get(id);
      req.onsuccess = function () { resolve(req.result || null); };
      req.onerror = function () { resolve(null); };
    });
  };

  OHV.getAllReceiptsMap = function () {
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
  };

  OHV.getReceiptCount = function () {
    return new Promise(function (resolve) {
      if (!dbInstance) return resolve(Object.keys(memStore.receipts).length);
      var tx = dbInstance.transaction('receipts', 'readonly');
      var req = tx.objectStore('receipts').count();
      req.onsuccess = function () { resolve(req.result || 0); };
      req.onerror = function () { resolve(0); };
    });
  };
})(window.OHV);
