(() => {
  const MAX_LENGTH = 2953;

  const PRESETS = {
    url: "https://example.com",
    text: "Conference Pass #2026 - Main Hall Gate B",
    wifi: "WIFI:T:WPA;S:GuestNetwork;P:welcome2026;;",
    email: "mailto:hello@example.com?subject=Inquiry",
  };

  const form = document.getElementById("qr-form");
  const inputEl = document.getElementById("qr-input");
  const charCountEl = document.getElementById("char-count");
  const errorBoxEl = document.getElementById("form-error");
  const errorTextEl = document.getElementById("form-error-text");

  const generateBtn = document.getElementById("generate-btn");
  const generateSpinner = document.getElementById("generate-spinner");
  const generateLabel = document.getElementById("generate-label");
  const clearBtn = document.getElementById("clear-btn");
  const headerClearBtn = document.getElementById("header-clear-btn");

  const fillColorInput = document.getElementById("fill-color");
  const backColorInput = document.getElementById("back-color");
  const fillHexLabel = document.getElementById("fill-color-hex");
  const backHexLabel = document.getElementById("back-color-hex");

  const previewMetaEl = document.getElementById("preview-meta");
  const previewEmptyEl = document.getElementById("preview-empty");
  const previewLoadingEl = document.getElementById("preview-loading");
  const previewResultEl = document.getElementById("preview-result");
  const qrImageEl = document.getElementById("qr-image");
  const downloadBtn = document.getElementById("download-btn");
  const downloadLabel = document.getElementById("download-label");
  const downloadStatusEl = document.getElementById("download-status");
  const downloadStatusTextEl = document.getElementById("download-status-text");

  const sizeButtons = document.querySelectorAll("[data-size]");
  const ecButtons = document.querySelectorAll("[data-ec]");
  const presetButtons = document.querySelectorAll("[data-preset]");

  const state = {
    size: "medium",
    errorCorrection: "M",
    fillColor: "#0F172A",
    backColor: "#FFFFFF",
    lastGeneratedPayload: null,
    lastImageDataUrl: "",
    isGenerating: false,
  };

  function updateCharCount() {
    const len = inputEl.value.length;
    charCountEl.textContent = `${len} / ${MAX_LENGTH}`;
  }

  function showError(message) {
    errorTextEl.textContent = message;
    errorBoxEl.classList.remove("hidden");
    inputEl.classList.add("has-error");
  }

  function clearError() {
    errorTextEl.textContent = "";
    errorBoxEl.classList.add("hidden");
    inputEl.classList.remove("has-error");
  }

  function showStatus(message) {
    downloadStatusTextEl.textContent = message;
    downloadStatusEl.classList.remove("hidden");
  }

  function clearStatus() {
    downloadStatusTextEl.textContent = "";
    downloadStatusEl.classList.add("hidden");
  }

  function setPreviewMode(mode) {
    previewEmptyEl.classList.toggle("hidden", mode !== "empty");
    previewLoadingEl.classList.toggle("hidden", mode !== "loading");
    previewResultEl.classList.toggle("hidden", mode !== "result");
  }

  function setLoading(loading) {
    state.isGenerating = loading;
    generateBtn.disabled = loading;
    generateSpinner.classList.toggle("hidden", !loading);
    generateLabel.textContent = loading ? "Generating..." : "Generate QR Code";
    if (loading) {
      downloadBtn.disabled = true;
      setPreviewMode("loading");
    }
  }

  function validateClientInput() {
    const raw = inputEl.value;
    const trimmed = raw.trim();

    if (!trimmed) {
      return "Please enter text, a URL, or other information before generating.";
    }
    if (trimmed.length > MAX_LENGTH) {
      return `Input exceeds the maximum allowed length of ${MAX_LENGTH} characters.`;
    }
    if (state.fillColor.toLowerCase() === state.backColor.toLowerCase()) {
      return "Foreground and background colors must differ so the QR code remains scannable.";
    }
    return null;
  }

  function buildPayload() {
    return {
      text: inputEl.value.trim(),
      size: state.size,
      error_correction: state.errorCorrection,
      fill_color: state.fillColor,
      back_color: state.backColor,
    };
  }

  async function generateQRCode() {
    if (state.isGenerating) return;

    clearError();
    clearStatus();

    const validationError = validateClientInput();
    if (validationError) {
      showError(validationError);
      inputEl.focus();
      return;
    }

    const payload = buildPayload();
    const prevMeta = previewMetaEl.textContent;
    setLoading(true);
    previewMetaEl.textContent = "Generating...";

    try {
      const response = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await response.json().catch(() => null);

      if (!response.ok || !data || !data.success) {
        const msg =
          (data && data.error) ||
          "Could not generate QR code. Please verify your input and try again.";
        showError(msg);
        previewMetaEl.textContent = state.lastImageDataUrl ? prevMeta : "Ready";
        setPreviewMode(state.lastImageDataUrl ? "result" : "empty");
        downloadBtn.disabled = !state.lastImageDataUrl;
        return;
      }

      state.lastGeneratedPayload = payload;
      state.lastImageDataUrl = data.image;

      qrImageEl.src = data.image;
      qrImageEl.alt = `QR code for ${payload.text.slice(0, 60)}`;
      setPreviewMode("result");
      downloadBtn.disabled = false;

      if (data.meta) {
        previewMetaEl.textContent = `${data.meta.width} × ${data.meta.height} px · Level ${data.meta.error_correction} · ${data.meta.length} chars`;
      } else {
        previewMetaEl.textContent = "PNG Ready";
      }
    } catch (_err) {
      showError("Network error while contacting the server. Please make sure the app is running.");
      setPreviewMode(state.lastImageDataUrl ? "result" : "empty");
      downloadBtn.disabled = !state.lastImageDataUrl;
      previewMetaEl.textContent = state.lastImageDataUrl ? prevMeta : "Ready";
    } finally {
      setLoading(false);
    }
  }

  async function downloadPNG() {
    if (!state.lastImageDataUrl || !state.lastGeneratedPayload) return;

    clearError();
    clearStatus();
    downloadBtn.disabled = true;
    downloadLabel.textContent = "Preparing PNG...";

    try {
      const response = await fetch("/api/download", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(state.lastGeneratedPayload),
      });

      if (!response.ok) {
        throw new Error("Download endpoint failed");
      }

      const blob = await response.blob();
      const blobUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = blobUrl;
      link.download = "qrcode.png";
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
      showStatus("Downloaded qrcode.png");
    } catch (_err) {
      // Fallback to data URL if direct download stream fails
      const link = document.createElement("a");
      link.href = state.lastImageDataUrl;
      link.download = "qrcode.png";
      document.body.appendChild(link);
      link.click();
      link.remove();
      showStatus("Downloaded qrcode.png");
    } finally {
      downloadBtn.disabled = false;
      downloadLabel.textContent = "Download PNG";
    }
  }

  function clearAll() {
    inputEl.value = "";
    updateCharCount();
    clearError();
    clearStatus();
    state.lastGeneratedPayload = null;
    state.lastImageDataUrl = "";
    qrImageEl.removeAttribute("src");
    previewMetaEl.textContent = "Ready";
    setPreviewMode("empty");
    downloadBtn.disabled = true;
    inputEl.focus();
  }

  // Event listeners
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    generateQRCode();
  });

  inputEl.addEventListener("input", () => {
    updateCharCount();
    if (errorBoxEl && !errorBoxEl.classList.contains("hidden")) {
      clearError();
    }
  });

  inputEl.addEventListener("keydown", (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
      event.preventDefault();
      generateQRCode();
    }
  });

  sizeButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      sizeButtons.forEach((b) => b.classList.remove("is-active"));
      btn.classList.add("is-active");
      state.size = btn.dataset.size || "medium";
    });
  });

  ecButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      ecButtons.forEach((b) => b.classList.remove("is-active"));
      btn.classList.add("is-active");
      state.errorCorrection = btn.dataset.ec || "M";
    });
  });

  presetButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      const key = btn.dataset.preset;
      if (key && PRESETS[key]) {
        inputEl.value = PRESETS[key];
        updateCharCount();
        clearError();
        clearStatus();
        inputEl.focus();
      }
    });
  });

  fillColorInput.addEventListener("input", (event) => {
    state.fillColor = event.target.value.toUpperCase();
    fillHexLabel.textContent = state.fillColor;
    clearError();
  });

  backColorInput.addEventListener("input", (event) => {
    state.backColor = event.target.value.toUpperCase();
    backHexLabel.textContent = state.backColor;
    clearError();
  });

  downloadBtn.addEventListener("click", downloadPNG);
  clearBtn.addEventListener("click", clearAll);
  headerClearBtn.addEventListener("click", clearAll);

  updateCharCount();
})();
