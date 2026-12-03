/* ==========================================================
   BINGKAI FAMILY - ALBUM (DUAL MODE)
   ----------------------------------------------------------
   File ini dipakai di 2 halaman:
   1. index.html → #albumGrid → load 6 foto terbaru (preview)
   2. album.html → #albumMasonry → load semua foto + lightbox + search

   Otomatis detect halaman berdasarkan element yang ada.
   Foto selalu diurutkan: terbaru di atas (reverse chronological).
   ========================================================== */

import { initializeApp } from
  "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getDatabase,
  ref,
  get,
  query,
  orderByChild,
  limitToLast
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";

import { firebaseConfig } from "./firebase-config.js";

const app = initializeApp(firebaseConfig);
const db = getDatabase(app);

console.log("[Album] album.js dimuat. Mendeteksi halaman...");

// =========================================================
// DETEKSI HALAMAN
// =========================================================

const albumGrid = document.getElementById("albumGrid");       // index.html
const albumMasonry = document.getElementById("albumMasonry"); // album.html
const albumSearch = document.getElementById("albumSearch");   // album.html
const albumStats = document.getElementById("albumStats");     // album.html

if (albumGrid) {
  // Mode 1: Preview di beranda (index.html)
  console.log("[Album] Mode: beranda preview (#albumGrid)");
  loadAlbumPreview();
} else if (albumMasonry) {
  // Mode 2: Full gallery (album.html)
  console.log("[Album] Mode: full gallery (#albumMasonry)");
  loadFullAlbum();
}

// =========================================================
// MODE 1: PREVIEW DI BERANDA (6 foto terbaru)
// =========================================================

async function loadAlbumPreview() {
  if (!albumGrid) return;

  albumGrid.innerHTML = '<div class="album-empty">Memuat foto keluarga...</div>';

  try {
    console.log("[Album] Mengirim query 6 foto terbaru...");

    const photosRef = query(
      ref(db, "photos"),
      orderByChild("createdAt"),
      limitToLast(6) // 6 foto terbaru
    );

    const snapshot = await get(photosRef);

    if (!snapshot.exists()) {
      albumGrid.innerHTML =
        '<div class="album-empty">' +
        'Belum ada foto. <a href="login.html" style="color:var(--gold);font-weight:600">' +
        'Masuk Admin</a> untuk menambah foto pertama.</div>';
      return;
    }

    // Collect + reverse (terbaru di atas)
    const photos = [];
    snapshot.forEach((child) => {
      photos.push(child.val());
    });
    photos.reverse();

    console.log("[Album] Preview dimuat:", photos.length, "foto");

    // Render
    albumGrid.innerHTML = "";
    photos.forEach((p) => {
      const photo = createPreviewPhoto(p);
      albumGrid.appendChild(photo);
    });
  } catch (err) {
    console.error("[Album] Error preview:", err);
    albumGrid.innerHTML =
      '<div class="album-empty">Gagal memuat foto. ' +
      escapeHtml(friendlyError(err)) + "</div>";
  }
}

/**
 * Buat 1 elemen foto untuk preview di beranda.
 * Klik foto → buka album.html (full gallery)
 */
function createPreviewPhoto(data) {
  const a = document.createElement("a");
  a.className = "album-photo";
  a.href = "album.html"; // klik → ke halaman full gallery
  a.style.cursor = "pointer";

  const img = document.createElement("img");
  img.src = data.data; // base64 data URL
  img.alt = data.caption || data.name || "Foto keluarga";
  img.loading = "lazy";

  const caption = document.createElement("div");
  caption.className = "album-caption";
  caption.textContent = data.caption || "";

  a.appendChild(img);
  if (data.caption) a.appendChild(caption);

  return a;
}

// =========================================================
// MODE 2: FULL GALLERY (album.html) + LIGHTBOX + SEARCH
// =========================================================

let allPhotos = [];
let currentLightboxIdx = 0;
const PHOTO_LIMIT = 100;

// Lightbox elements (hanya ada di album.html)
const lightbox = document.getElementById("lightbox");
const lightboxImg = document.getElementById("lightboxImg");
const lightboxCaption = document.getElementById("lightboxCaption");
const lightboxClose = document.getElementById("lightboxClose");
const lightboxPrev = document.getElementById("lightboxPrev");
const lightboxNext = document.getElementById("lightboxNext");

async function loadFullAlbum() {
  if (!albumMasonry) return;

  try {
    console.log("[Album] Mengirim query semua foto...");

    const photosRef = query(
      ref(db, "photos"),
      orderByChild("createdAt"),
      limitToLast(PHOTO_LIMIT)
    );

    const snap = await get(photosRef);

    if (!snap.exists()) {
      albumMasonry.innerHTML = `
        <div class="feature-empty">
          <p>Belum ada foto di album.</p>
          <a href="login.html">Masuk Admin untuk Upload</a>
        </div>`;
      return;
    }

    allPhotos = [];
    snap.forEach((child) => {
      allPhotos.push(child.val());
    });
    allPhotos.reverse(); // terbaru di atas

    console.log("[Album] Full gallery dimuat:", allPhotos.length, "foto");

    // Update stats
    if (albumStats) {
      albumStats.innerHTML =
        '<div class="feature-stat"><strong>' + allPhotos.length + '</strong><small>FOTO</small></div>';
    }

    renderMasonry();
  } catch (err) {
    console.error("[Album] Error full gallery:", err);
    albumMasonry.innerHTML = `
      <div class="feature-empty">
        <p>Gagal memuat album.</p>
        <small>${escapeHtml(err.message)}</small>
      </div>`;
  }
}

function renderMasonry() {
  const term = (albumSearch && albumSearch.value || "").toLowerCase().trim();

  let filtered = allPhotos;
  if (term) {
    filtered = allPhotos.filter((p) => {
      const caption = (p.caption || "").toLowerCase();
      const name = (p.name || "").toLowerCase();
      return caption.includes(term) || name.includes(term);
    });
  }

  if (filtered.length === 0) {
    albumMasonry.innerHTML = `
      <div class="feature-empty">
        <p>Tidak ada foto yang cocok.</p>
      </div>`;
    return;
  }

  albumMasonry.innerHTML = filtered.map((p, idx) => `
    <div class="album-item" data-idx="${idx}">
      <img src="${escapeAttr(p.data)}" alt="${escapeAttr(p.caption || p.name || "Foto keluarga")}" loading="lazy">
      ${p.caption ? `<div class="album-item-caption">${escapeHtml(p.caption)}</div>` : ""}
    </div>
  `).join("");

  // Wire click → lightbox
  albumMasonry.querySelectorAll(".album-item").forEach((item) => {
    item.addEventListener("click", () => {
      const idx = parseInt(item.dataset.idx);
      openLightbox(filtered, idx);
    });
  });
}

function openLightbox(photos, idx) {
  currentLightboxIdx = idx;
  showLightboxPhoto(photos);
  if (lightbox) lightbox.classList.add("active");
}

function showLightboxPhoto(photos) {
  const p = photos[currentLightboxIdx];
  if (!p) return;
  if (lightboxImg) lightboxImg.src = p.data;
  if (lightboxCaption) lightboxCaption.textContent = p.caption || p.name || "";
}

// Lightbox navigation (hanya jika elements ada)
if (lightboxClose) {
  lightboxClose.addEventListener("click", () => {
    if (lightbox) lightbox.classList.remove("active");
  });
}

if (lightboxPrev) {
  lightboxPrev.addEventListener("click", () => {
    currentLightboxIdx = (currentLightboxIdx - 1 + allPhotos.length) % allPhotos.length;
    showLightboxPhoto(allPhotos);
  });
}

if (lightboxNext) {
  lightboxNext.addEventListener("click", () => {
    currentLightboxIdx = (currentLightboxIdx + 1) % allPhotos.length;
    showLightboxPhoto(allPhotos);
  });
}

if (lightbox) {
  lightbox.addEventListener("click", (e) => {
    if (e.target === lightbox) lightbox.classList.remove("active");
  });
}

document.addEventListener("keydown", (e) => {
  if (!lightbox || !lightbox.classList.contains("active")) return;
  if (e.key === "Escape") lightbox.classList.remove("active");
  if (e.key === "ArrowLeft" && lightboxPrev) lightboxPrev.click();
  if (e.key === "ArrowRight" && lightboxNext) lightboxNext.click();
});

// Search (hanya jika search input ada)
if (albumSearch) {
  albumSearch.addEventListener("input", renderMasonry);
}

// =========================================================
// UTIL
// =========================================================

function friendlyError(err) {
  const msg = err.message || String(err);
  if (/index not defined/i.test(msg)) {
    return 'Rules butuh .indexOn untuk "createdAt". Lihat README.';
  }
  if (/permission denied/i.test(msg)) {
    return "Permission denied. Periksa Realtime Database Rules.";
  }
  return msg;
}

function escapeHtml(str) {
  if (str == null) return "";
  return String(str)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

function escapeAttr(str) { return escapeHtml(str); }

// Footer year
const footerYear = document.getElementById("footerYear");
if (footerYear) {
  footerYear.textContent =
    "© " + new Date().getFullYear() + " BINGKAI FAMILY. All Rights Reserved.";
}

// Trigger load saat DOM siap
if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", () => {
    if (albumGrid) loadAlbumPreview();
    // album.html mode sudah di-trigger di atas
  });
}

console.log("[Album] album.js siap.");
