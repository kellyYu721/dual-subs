const FRONTEND_LOGS_ENABLED = false;

// ======= CONFIGURATION =======
//const TRANSLATION_API_URL = "http://localhost:3000/translate";
const TRANSLATION_API_URL = "https://dual-subs-backend.onrender.com/translate";
const EXTENSION_SECRET = "mydualsubs2026";  // same value you put in Render
let sourceLang = "";  // Netflix subtitle language
let targetLang = "zh";   // second subtitle language (Chinese)

// ============= FUNCTION ======================

function hideOriginalNetflixSubtitles() {
  // Only inject once
  if (document.getElementById("dual-subs-hide-original-style")) return;

  const style = document.createElement("style");
  style.id = "dual-subs-hide-original-style";
  style.textContent = `
    /* Hide Netflix built-in subtitles, but keep them in the DOM for us to read */
    .player-timedtext {
      opacity: 0 !important;
    }
  `;
  document.head.appendChild(style);

  if (FRONTEND_LOGS_ENABLED) {
    console.log("[DualSubs] Injected CSS to hide original Netflix subtitles");
  }
}

if (FRONTEND_LOGS_ENABLED) {
  console.log("[DualSubs] content script loaded (DOM + translation)");
}

let overlayElement = null;
let lastOriginalText = "";
let domLoggedState = "";

// cache: originalText -> translatedText
const translationCache = {};
let currentSubtitleId = 0; // to avoid race conditions

init();

function init() {
  waitForVideoElement().then((video) => {
    if (FRONTEND_LOGS_ENABLED) {
      console.log("[DualSubs] Video element found:", video);
    }
    createSubtitleOverlay();
    createLanguageSelector();
    startSubtitleLoop();
  });
}

function waitForVideoElement() {
  return new Promise((resolve) => {
    const tryFind = () => {
      const video = document.querySelector("video");
      if (video) {
        resolve(video);
      } else {
        if (FRONTEND_LOGS_ENABLED) {
          console.log("[DualSubs] Waiting for video element...");
        }
        setTimeout(tryFind, 1000);
      }
    };
    tryFind();
  });
}

  
function createLanguageSelector() {
    if (document.getElementById("dual-subs-lang-selector")) return;

    const container = document.createElement("div");
    container.id = "dual-subs-lang-selector";
    container.style.position = "fixed";
    container.style.right = "20px";
    container.style.bottom = "20px";
    container.style.zIndex = "999999";
    container.style.background = "rgba(0, 0, 0, 0.6)";
    container.style.color = "#fff";
    container.style.padding = "6px 10px";
    container.style.borderRadius = "6px";
    container.style.fontSize = "12px";
    container.style.fontFamily =
    "system-ui, -apple-system, BlinkMacSystemFont, sans-serif";
    container.style.display = "flex";
    container.style.alignItems = "center";
    container.style.gap = "10px";

    // Small helper to style selects consistently
    const styleSelect = (sel) => {
    sel.style.background = "transparent";
    sel.style.color = "#fff";
    sel.style.border = "1px solid #aaa";
    sel.style.borderRadius = "4px";
    sel.style.padding = "2px 4px";
    sel.style.outline = "none";
    };

    // ----- Translate FROM -----
    const fromWrap = document.createElement("div");
    fromWrap.style.display = "flex";
    fromWrap.style.alignItems = "center";
    fromWrap.style.gap = "4px";

    const fromLabel = document.createElement("span");
    fromLabel.textContent = "From:";

    const fromSelect = document.createElement("select");
    fromSelect.id = "dual-subs-lang-from";
    styleSelect(fromSelect);

    const sourceLanguages = [
        { label: "Auto Detect", value: "" },
        { label: "English", value: "en" },
        { label: "Chinese", value: "zh" },
        { label: "Japanese", value: "ja" },
        { label: "Korean", value: "ko" },
        { label: "French", value: "fr" },
        { label: "German", value: "de" },
        { label: "Spanish", value: "es" },
    ];

    sourceLanguages.forEach((lang) => {
    const option = document.createElement("option");
    option.value = lang.value;
    option.textContent = lang.label;
    if (lang.value === sourceLang) option.selected = true;
    fromSelect.appendChild(option);
    });

    // ----- Translate TO -----
    const toWrap = document.createElement("div");
    toWrap.style.display = "flex";
    toWrap.style.alignItems = "center";
    toWrap.style.gap = "4px";

    const toLabel = document.createElement("span");
    toLabel.textContent = "To:";

    const toSelect = document.createElement("select");
    toSelect.id = "dual-subs-lang-to";
    styleSelect(toSelect);

    const targetLanguages = [
        { label: "Auto Detect", value: "" },
        { label: "English", value: "en" },
        { label: "Chinese", value: "zh" },
        { label: "Japanese", value: "ja" },
        { label: "Korean", value: "ko" },
        { label: "French", value: "fr" },
        { label: "German", value: "de" },
        { label: "Spanish", value: "es" },
    ];

    targetLanguages.forEach((lang) => {
    const option = document.createElement("option");
    option.value = lang.value;
    option.textContent = lang.label;
    if (lang.value === targetLang) option.selected = true;
    toSelect.appendChild(option);
    });

    const clearCache = () => {
    for (const key in translationCache) delete translationCache[key];
    };

    fromSelect.addEventListener("change", () => {
    sourceLang = fromSelect.value; // "" = auto
    clearCache();
    currentSubtitleId++; // avoid applying stale results
    });

    toSelect.addEventListener("change", () => {
    targetLang = toSelect.value;
    clearCache();
    currentSubtitleId++; // avoid applying stale results
    });

    fromWrap.appendChild(fromLabel);
    fromWrap.appendChild(fromSelect);

    toWrap.appendChild(toLabel);
    toWrap.appendChild(toSelect);

    container.appendChild(fromWrap);
    container.appendChild(toWrap);

    document.body.appendChild(container);
}

function createSubtitleOverlay() {
  let overlay = document.getElementById("dual-subtitle-overlay");
  if (!overlay) {
    overlay = document.createElement("div");
    overlay.id = "dual-subtitle-overlay";
    overlay.textContent = "";
    document.body.appendChild(overlay);
    if (FRONTEND_LOGS_ENABLED) {
      console.log("[DualSubs] Overlay created");
    }
  }
  overlayElement = overlay;
}

// Main loop: read Netflix subtitle from DOM and handle translation
function startSubtitleLoop() {
  setInterval(() => {
    if (!overlayElement) return;

    const original = getSubtitleFromDom();

    if (!original) {
      if (overlayElement.textContent !== "" && domLoggedState !== "empty") {
        if (FRONTEND_LOGS_ENABLED) {
          console.log("[DualSubs] No subtitle text in DOM, clearing overlay");
        }
        domLoggedState = "empty";
      }
      overlayElement.textContent = "";
      lastOriginalText = "";
      return;
    }

    if (original === lastOriginalText) {
      // same line, do nothing
      return;
    }

    lastOriginalText = original;
    domLoggedState = "hasText";
    currentSubtitleId++; // mark this as the newest subtitle
    const thisId = currentSubtitleId;

    if (FRONTEND_LOGS_ENABLED) {
      console.log("[DualSubs] New subtitle from DOM:", original);
    }

    // show immediate "translating..." placeholder (Chinese only in overlay)
    //overlayElement.textContent = formatDualSubtitle(original, "(translating...)");

    // translate asynchronously and update when ready
    translateWithCache(original)
      .then((translated) => {
        // If a newer subtitle appeared, ignore this result
        if (thisId !== currentSubtitleId) return;

        const finalTranslated = translated || "(translation failed)";
        overlayElement.textContent = formatDualSubtitle(original, finalTranslated);
      })
      .catch((err) => {
        if (FRONTEND_LOGS_ENABLED) {
          console.error("[DualSubs] Translation error:", err);
        }
        if (thisId !== currentSubtitleId) return;
        overlayElement.textContent = formatDualSubtitle(original, "(translation error)");
      });
  }, 200); // 5x per second
}

/**
 * Try several known selectors that Netflix uses for subtitle text.
 */
function getSubtitleFromDom() {
    const selectors = [
      '[data-uia="player-timedtext"]',
      '.player-timedtext',
      '.player-timedtext-text-container',
      '.nf-player-Subtitles',
      '.video-text',
    ];
  
    for (const sel of selectors) {
      const el = document.querySelector(sel);
      if (el) {
        // ✅ For Option A: hide Netflix's own subtitle
        hideOriginalNetflixSubtitles();
  
        const text = el.innerText.trim();
        if (text) {
          if (domLoggedState !== "selector-" + sel) {
            if (FRONTEND_LOGS_ENABLED) {
              console.log("[DualSubs] Using DOM selector:", sel);
            }
            domLoggedState = "selector-" + sel;
          }
          return text;
        }
      }
    }
  
    return "";
  }
  

/**
 * Format subtitle for overlay.
 * Option 2: ONLY show translated line in overlay.
 */
function formatDualSubtitle(original, translated) {
    // First line: original (from Netflix)
    // Second line: translated (from DeepL)
    return original + "\n" + translated;
  }
  

/**
 * Translate with cache: if we've already translated this line, reuse it.
 */
function translateWithCache(originalText) {
    const cacheKey = `${originalText}__${targetLang}`;
  
    if (translationCache[cacheKey]) {
      return Promise.resolve(translationCache[cacheKey]);
    }
  
    return requestTranslationFromBackend(originalText).then((translated) => {
      if (translated) {
        translationCache[cacheKey] = translated;
      }
      return translated;
    });
  }

/**
 * Call your backend translation API.
 * Expected response: JSON { translatedText: string }
 */
async function requestTranslationFromBackend(text) {
  if (FRONTEND_LOGS_ENABLED) {
    console.log("[DualSubs] Requesting translation for:", text);
  }

  const res = await fetch(TRANSLATION_API_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      text,
      sourceLang: sourceLang,
      targetLang: targetLang,
    }),
  });

  if (!res.ok) {
    if (FRONTEND_LOGS_ENABLED) {
      console.error("[DualSubs] Translation API HTTP error:", res.status, res.statusText);
    }
    return "";
  }

  let data;
  try {
    data = await res.json();
  } catch (e) {
    if (FRONTEND_LOGS_ENABLED) {
      console.error("[DualSubs] Failed to parse translation JSON:", e);
    }
    return "";
  }

  if (!data || typeof data.translatedText !== "string") {
    if (FRONTEND_LOGS_ENABLED) {
      console.error("[DualSubs] Invalid translation response:", data);
    }
    return "";
  }

  if (FRONTEND_LOGS_ENABLED) {
    console.log("[DualSubs] Translation result:", data.translatedText);
  }
  return data.translatedText.trim();
}