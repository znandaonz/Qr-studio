import React, {useRef, useState} from 'react';
import {AlertCircle, CheckCircle2, Download, Loader2} from 'lucide-react';

const MAX_LENGTH = 2953;

type SizeOption = 'small' | 'medium' | 'large';
type ErrorLevel = 'L' | 'M' | 'Q' | 'H';

interface QRMeta {
  width: number;
  height: number;
  error_correction: ErrorLevel;
  length: number;
}

interface GeneratedPayload {
  text: string;
  size: SizeOption;
  error_correction: ErrorLevel;
  fill_color: string;
  back_color: string;
}

const PRESETS: {key: string; label: string; value: string}[] = [
  {key: 'url', label: 'Website URL', value: 'https://example.com'},
  {key: 'text', label: 'Plain Text', value: 'Conference Pass #2026 - Main Hall Gate B'},
  {key: 'wifi', label: 'Wi-Fi', value: 'WIFI:T:WPA;S:GuestNetwork;P:welcome2026;;'},
  {key: 'email', label: 'Email', value: 'mailto:hello@example.com?subject=Inquiry'},
];

const SIZE_OPTIONS: {value: SizeOption; label: string}[] = [
  {value: 'small', label: '256 px'},
  {value: 'medium', label: '384 px'},
  {value: 'large', label: '512 px'},
];

const EC_OPTIONS: {value: ErrorLevel; label: string}[] = [
  {value: 'L', label: 'L (7%)'},
  {value: 'M', label: 'M (15%)'},
  {value: 'Q', label: 'Q (25%)'},
  {value: 'H', label: 'H (30%)'},
];

export default function App() {
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  const [text, setText] = useState('');
  const [size, setSize] = useState<SizeOption>('medium');
  const [errorCorrection, setErrorCorrection] = useState<ErrorLevel>('M');
  const [fillColor, setFillColor] = useState('#0F172A');
  const [backColor, setBackColor] = useState('#FFFFFF');

  const [isGenerating, setIsGenerating] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const [qrImage, setQrImage] = useState<string | null>(null);
  const [qrMeta, setQrMeta] = useState<QRMeta | null>(null);
  const [lastPayload, setLastPayload] = useState<GeneratedPayload | null>(null);

  function validateInput(): string | null {
    const trimmed = text.trim();
    if (!trimmed) {
      return 'Please enter text, a URL, or other information before generating.';
    }
    if (trimmed.length > MAX_LENGTH) {
      return `Input exceeds the maximum allowed length of ${MAX_LENGTH} characters.`;
    }
    if (fillColor.toLowerCase() === backColor.toLowerCase()) {
      return 'Foreground and background colors must differ so the QR code remains scannable.';
    }
    return null;
  }

  async function handleGenerate(e?: React.FormEvent) {
    if (e) e.preventDefault();
    if (isGenerating) return;

    setErrorMessage(null);
    setStatusMessage(null);

    const validationError = validateInput();
    if (validationError) {
      setErrorMessage(validationError);
      inputRef.current?.focus();
      return;
    }

    const payload: GeneratedPayload = {
      text: text.trim(),
      size,
      error_correction: errorCorrection,
      fill_color: fillColor,
      back_color: backColor,
    };

    setIsGenerating(true);

    try {
      const response = await fetch('/api/generate', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify(payload),
      });

      const data = await response.json().catch(() => null);
      if (!response.ok || !data || !data.success) {
        setErrorMessage(
          (data && data.error) ||
            'Could not generate QR code. Please verify your input and try again.'
        );
        return;
      }

      setQrImage(data.image);
      setQrMeta(data.meta ?? null);
      setLastPayload(payload);
    } catch {
      setErrorMessage(
        'Network error while contacting the server. Please make sure the app is running.'
      );
    } finally {
      setIsGenerating(false);
    }
  }

  async function handleDownload() {
    if (!qrImage || !lastPayload || isDownloading) return;

    setErrorMessage(null);
    setStatusMessage(null);
    setIsDownloading(true);

    try {
      const response = await fetch('/api/download', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify(lastPayload),
      });

      if (!response.ok) {
        throw new Error('Download failed');
      }

      const blob = await response.blob();
      const blobUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = 'qrcode.png';
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
      setStatusMessage('Downloaded qrcode.png');
    } catch {
      const link = document.createElement('a');
      link.href = qrImage;
      link.download = 'qrcode.png';
      document.body.appendChild(link);
      link.click();
      link.remove();
      setStatusMessage('Downloaded qrcode.png');
    } finally {
      setIsDownloading(false);
    }
  }

  function handleClear() {
    setText('');
    setErrorMessage(null);
    setStatusMessage(null);
    setQrImage(null);
    setQrMeta(null);
    setLastPayload(null);
    inputRef.current?.focus();
  }

  function applyPreset(value: string) {
    setText(value);
    setErrorMessage(null);
    setStatusMessage(null);
    inputRef.current?.focus();
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      handleGenerate();
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Top Bar Contract: 3 clean zones */}
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-[1120px] mx-auto px-6 py-3.5 flex items-center justify-between gap-8">
          <a
            href="/"
            className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            QR Studio
          </a>

          <nav className="hidden md:flex items-center gap-5" aria-label="Sample presets">
            {PRESETS.map((preset) => (
              <button
                key={preset.key}
                type="button"
                onClick={() => applyPreset(preset.value)}
                className="py-1.5 text-sm font-medium text-slate-600 hover:text-slate-900 border-b-2 border-transparent hover:border-slate-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-blue-600 focus-visible:outline-offset-2 rounded-xs"
              >
                {preset.label}
              </button>
            ))}
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={handleClear}
              className="px-3.5 py-2 text-xs font-semibold text-slate-600 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 hover:text-slate-900 hover:border-slate-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-blue-600 focus-visible:outline-offset-2"
            >
              Clear
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-[1120px] mx-auto px-4 sm:px-6 py-8 sm:py-10">
        <section className="mb-7">
          <h1 className="text-[clamp(1.75rem,3vw,2.25rem)] font-bold tracking-tight text-slate-900 text-balance mb-2">
            QR Code Generator
          </h1>
          <p className="text-[15.5px] text-slate-600 max-w-[62ch]">
            Encode URLs, plain text, Wi-Fi credentials, or contact details into a crisp PNG ready
            for print or screen.
          </p>
        </section>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Left Column: Input & Configuration */}
          <section
            className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 sm:p-6 flex flex-col"
            aria-labelledby="input-heading"
          >
            <form onSubmit={handleGenerate} noValidate className="flex flex-col flex-1">
              <div className="flex items-baseline justify-between gap-3 mb-2">
                <label
                  id="input-heading"
                  htmlFor="qr-input"
                  className="text-sm font-semibold text-slate-900"
                >
                  Content to encode
                </label>
                <span
                  className="font-mono text-xs tabular-nums text-slate-500"
                  aria-live="polite"
                >
                  {text.length} / {MAX_LENGTH}
                </span>
              </div>

              <textarea
                ref={inputRef}
                id="qr-input"
                name="text"
                rows={5}
                maxLength={MAX_LENGTH}
                value={text}
                onChange={(e) => {
                  setText(e.target.value);
                  if (errorMessage) setErrorMessage(null);
                }}
                onKeyDown={handleKeyDown}
                placeholder="https://example.com or enter any text..."
                aria-describedby="input-hint"
                className={`w-full min-h-[136px] resize-y px-3.5 py-3 text-[15px] leading-relaxed text-slate-900 bg-slate-50 rounded-lg border transition-colors focus:outline-none focus:bg-white ${
                  errorMessage
                    ? 'border-red-600 ring-3 ring-red-600/10'
                    : 'border-slate-200 focus:border-blue-600 focus:ring-3 focus:ring-blue-600/20'
                }`}
              />

              <p id="input-hint" className="mt-2 text-[13px] text-slate-500">
                Tip: Press{' '}
                <kbd className="font-mono text-xs px-1.5 py-0.5 bg-slate-100 border border-slate-200 rounded text-slate-700">
                  Ctrl
                </kbd>{' '}
                +{' '}
                <kbd className="font-mono text-xs px-1.5 py-0.5 bg-slate-100 border border-slate-200 rounded text-slate-700">
                  Enter
                </kbd>{' '}
                to generate. Whitespace-only input is rejected.
              </p>

              {errorMessage && (
                <div
                  role="alert"
                  className="mt-3.5 px-3 py-2.5 rounded-lg border border-red-200 bg-red-50 text-red-700 flex items-start gap-2 text-sm"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{errorMessage}</span>
                </div>
              )}

              <div className="mt-5 space-y-4">
                <div>
                  <span className="block text-sm font-semibold text-slate-900 mb-2">
                    Output Size
                  </span>
                  <div
                    className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg"
                    role="group"
                    aria-label="Output size"
                  >
                    {SIZE_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setSize(opt.value)}
                        className={`py-2 px-3 rounded-md text-xs sm:text-[13px] whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-blue-600 ${
                          size === opt.value
                            ? 'bg-white text-slate-900 font-semibold shadow-xs'
                            : 'text-slate-600 font-medium hover:text-slate-900'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="block text-sm font-semibold text-slate-900 mb-2">
                    Error Correction
                  </span>
                  <div
                    className="grid grid-cols-4 gap-1 p-1 bg-slate-100 rounded-lg"
                    role="group"
                    aria-label="Error correction level"
                  >
                    {EC_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setErrorCorrection(opt.value)}
                        className={`py-2 px-2 rounded-md text-xs sm:text-[13px] whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-blue-600 ${
                          errorCorrection === opt.value
                            ? 'bg-white text-slate-900 font-semibold shadow-xs'
                            : 'text-slate-600 font-medium hover:text-slate-900'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="flex flex-col gap-1.5 cursor-pointer">
                  <span className="text-sm font-semibold text-slate-900">Foreground</span>
                  <span className="flex items-center gap-2.5 px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg">
                    <input
                      type="color"
                      value={fillColor}
                      onChange={(e) => {
                        setFillColor(e.target.value.toUpperCase());
                        if (errorMessage) setErrorMessage(null);
                      }}
                      aria-label="Foreground color"
                      className="w-7 h-7 rounded border border-slate-200 p-0 bg-transparent cursor-pointer"
                    />
                    <span className="font-mono text-[13px] tabular-nums text-slate-600 uppercase">
                      {fillColor}
                    </span>
                  </span>
                </label>

                <label className="flex flex-col gap-1.5 cursor-pointer">
                  <span className="text-sm font-semibold text-slate-900">Background</span>
                  <span className="flex items-center gap-2.5 px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg">
                    <input
                      type="color"
                      value={backColor}
                      onChange={(e) => {
                        setBackColor(e.target.value.toUpperCase());
                        if (errorMessage) setErrorMessage(null);
                      }}
                      aria-label="Background color"
                      className="w-7 h-7 rounded border border-slate-200 p-0 bg-transparent cursor-pointer"
                    />
                    <span className="font-mono text-[13px] tabular-nums text-slate-600 uppercase">
                      {backColor}
                    </span>
                  </span>
                </label>
              </div>

              <div className="mt-6 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                <button
                  type="submit"
                  disabled={isGenerating}
                  className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 active:translate-y-px text-white text-[15px] font-semibold whitespace-nowrap shrink-0 transition-colors disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer focus-visible:outline-2 focus-visible:outline-blue-600 focus-visible:outline-offset-2"
                >
                  {isGenerating && (
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  )}
                  <span>{isGenerating ? 'Generating...' : 'Generate QR Code'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleClear}
                  className="inline-flex items-center justify-center min-h-[44px] px-5 py-2.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 hover:border-slate-300 text-slate-900 text-[15px] font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-blue-600 focus-visible:outline-offset-2"
                >
                  Clear
                </button>
              </div>
            </form>
          </section>

          {/* Right Column: Preview & PNG Export */}
          <section
            className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 sm:p-6 flex flex-col justify-between"
            aria-labelledby="preview-heading"
          >
            <div className="flex items-baseline justify-between gap-3 mb-4">
              <h2 id="preview-heading" className="text-base font-semibold text-slate-900">
                Preview
              </h2>
              <span className="font-mono text-xs tabular-nums text-slate-500">
                {isGenerating
                  ? 'Generating...'
                  : qrMeta
                    ? `${qrMeta.width} × ${qrMeta.height} px · Level ${qrMeta.error_correction} · ${qrMeta.length} chars`
                    : 'Ready'}
              </span>
            </div>

            <div className="flex-1 min-h-[296px] border border-slate-200 rounded-lg preview-dots flex items-center justify-center p-5">
              {isGenerating ? (
                <div className="flex flex-col items-center gap-3" aria-live="polite">
                  <div className="w-[220px] h-[220px] rounded-md bg-slate-200 animate-pulse" />
                  <p className="text-[13px] text-slate-600">Rendering PNG...</p>
                </div>
              ) : qrImage ? (
                <div className="bg-white p-2.5 rounded-md border border-slate-200">
                  <img
                    src={qrImage}
                    alt={`QR code for ${lastPayload?.text.slice(0, 60) ?? 'input'}`}
                    className="w-full max-w-[256px] aspect-square block qr-pixelated"
                  />
                </div>
              ) : (
                <div className="text-center max-w-[240px] text-slate-500">
                  <svg
                    className="w-14 h-14 mx-auto mb-3 text-slate-300"
                    viewBox="0 0 64 64"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    aria-hidden="true"
                  >
                    <rect x="8" y="8" width="18" height="18" rx="2" />
                    <rect x="13" y="13" width="8" height="8" fill="currentColor" stroke="none" />
                    <rect x="38" y="8" width="18" height="18" rx="2" />
                    <rect x="43" y="13" width="8" height="8" fill="currentColor" stroke="none" />
                    <rect x="8" y="38" width="18" height="18" rx="2" />
                    <rect x="13" y="43" width="8" height="8" fill="currentColor" stroke="none" />
                    <path
                      d="M38 38h6v6h-6zM50 38h6v6h-6zM44 44h6v6h-6zM38 50h6v6h-6zM50 50h6v6h-6z"
                      fill="currentColor"
                      stroke="none"
                    />
                  </svg>
                  <p className="text-[15px] font-semibold text-slate-600 mb-1">No QR code yet</p>
                  <p className="text-[13px] text-slate-500">
                    Enter text or a URL on the left and click Generate QR Code.
                  </p>
                </div>
              )}
            </div>

            {statusMessage && (
              <div
                role="status"
                className="mt-3.5 px-3 py-2.5 rounded-lg border border-green-200 bg-green-50 text-green-700 flex items-start gap-2 text-sm"
              >
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{statusMessage}</span>
              </div>
            )}

            <div className="mt-5">
              <button
                type="button"
                onClick={handleDownload}
                disabled={!qrImage || isGenerating || isDownloading}
                className="w-full inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 active:translate-y-px text-white text-[15px] font-semibold whitespace-nowrap transition-colors disabled:opacity-55 disabled:cursor-not-allowed cursor-pointer focus-visible:outline-2 focus-visible:outline-blue-600 focus-visible:outline-offset-2"
              >
                <Download className="w-[18px] h-[18px] shrink-0" aria-hidden="true" />
                <span>{isDownloading ? 'Preparing PNG...' : 'Download PNG'}</span>
              </button>
            </div>
          </section>
        </div>
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="max-w-[1120px] mx-auto px-6 py-4 flex items-center gap-2 text-[13px] text-slate-500">
          <span>QR Studio</span>
          <span aria-hidden="true">&middot;</span>
          <span>High-contrast PNG export</span>
        </div>
      </footer>
    </div>
  );
}
