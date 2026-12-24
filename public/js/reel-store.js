// The video highlights reel, kept in this browser on this device (Neil, 19 Dec 2026).
//
// New clips are saved in the browser's own storage (IndexedDB), the same as
// keeping them on your phone. They only come to The Com’mon People if the person presses
// Save to my account on one (accounts/clips.js). Each account's clips are
// labelled with its reelKey (from /api/account/me), so if two people share a
// computer, neither sees the other's reel. Used by the guided recorder
// (/intro-video.html) and My profile (/account/me.html).
//
// window.CqReel.list(key)                  -> Promise of [{ part, blob, mime, dur, savedAt }]
// window.CqReel.put(key, part, blob, meta) -> Promise
// window.CqReel.remove(key, part)          -> Promise
// window.CqReel.clear(key)                 -> Promise
(function () {
  "use strict";
  var DB = "cq-reel", STORE = "clips", dbp = null;
  function open() {
    if (dbp) return dbp;
    dbp = new Promise(function (res, rej) {
      if (!window.indexedDB) return rej(new Error("no-storage"));
      var r;
      try { r = indexedDB.open(DB, 1); } catch (e) { return rej(e); }
      r.onupgradeneeded = function () {
        var s = r.result.createObjectStore(STORE, { keyPath: "id" });
        s.createIndex("owner", "owner", { unique: false });
      };
      r.onsuccess = function () { res(r.result); };
      r.onerror = function () { rej(r.error || new Error("no-storage")); };
    });
    dbp.catch(function () { dbp = null; });
    return dbp;
  }
  function tx(mode, fn) {
    return open().then(function (db) {
      return new Promise(function (res, rej) {
        var t = db.transaction(STORE, mode), out;
        t.oncomplete = function () { res(out); };
        t.onerror = t.onabort = function () { rej(t.error || new Error("storage")); };
        out = fn(t.objectStore(STORE));
      });
    });
  }
  function ok(key) { return typeof key === "string" && /^[a-f0-9]{8,64}$/.test(key); }

  window.CqReel = {
    available: !!window.indexedDB,
    list: function (key) {
      if (!ok(key)) return Promise.resolve([]);
      var found = [];
      return tx("readonly", function (s) {
        var c = s.index("owner").openCursor(IDBKeyRange.only(key));
        c.onsuccess = function () { var cur = c.result; if (cur) { found.push(cur.value); cur.continue(); } };
      }).then(function () { return found; });
    },
    put: function (key, part, blob, meta) {
      if (!ok(key)) return Promise.reject(new Error("no-key"));
      var m = meta || {};
      return tx("readwrite", function (s) {
        s.put({ id: key + ":" + part, owner: key, part: part, blob: blob, mime: blob.type || m.mime || "video/webm", dur: Number(m.dur) || 0, savedAt: new Date().toISOString() });
      });
    },
    remove: function (key, part) {
      if (!ok(key)) return Promise.resolve();
      return tx("readwrite", function (s) { s.delete(key + ":" + part); });
    },
    clear: function (key) {
      if (!ok(key)) return Promise.resolve();
      return tx("readwrite", function (s) {
        var c = s.index("owner").openCursor(IDBKeyRange.only(key));
        c.onsuccess = function () { var cur = c.result; if (cur) { cur.delete(); cur.continue(); } };
      });
    },
  };
})();
