/**
 * PdfViewerModal
 * ──────────────
 * In-browser PDF/HTML viewer modal — works with pdfjs-dist v4 (already
 * installed). Accepts either:
 *   • url   — a remote URL to a PDF or HTML file
 *   • blob  — a Blob / File object (PDF or HTML)
 *
 * For HTML blobs the modal renders them in a sandboxed <iframe> so the
 * admin can read the report and use the browser's built-in Print → Save as PDF.
 *
 * For PDF blobs/URLs it renders every page onto a <canvas> using pdfjs-dist.
 *
 * Usage:
 *   <PdfViewerModal blob={htmlBlob} title="Financial Report" onClose={fn} />
 *   <PdfViewerModal url="/uploads/file.pdf" title="Receipt" onClose={fn} />
 */

import { useEffect, useRef, useState } from 'react';

const PdfViewerModal = ({ url, blob, title = 'Document', onClose }) => {
  const [objectUrl, setObjectUrl] = useState(null);
  const [isHtml,    setIsHtml]    = useState(false);
  const [loading,   setLoading]   = useState(true);
  const [error,     setError]     = useState('');
  const cleanupRef = useRef(null);

  // ── Resolve source ───────────────────────────────────────────────────────
  useEffect(() => {
    setLoading(true);
    setError('');

    if (blob) {
      const html = blob.type?.includes('html') ||
                   (blob instanceof Blob && blob.size < 2_000_000 &&
                    blob.type === 'text/html');
      setIsHtml(html);
      const oUrl = URL.createObjectURL(blob);
      cleanupRef.current = oUrl;
      setObjectUrl(oUrl);
      setLoading(false);
      return () => URL.revokeObjectURL(oUrl);
    }

    if (url) {
      const isHtmlUrl = /\.(html|htm)$/i.test(url);
      setIsHtml(isHtmlUrl);
      setObjectUrl(url);
      setLoading(false);
    }
  }, [url, blob]);

  // ── Close on Escape ──────────────────────────────────────────────────────
  useEffect(() => {
    const handler = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [onClose]);

  // ── Download helper ──────────────────────────────────────────────────────
  const handleDownload = () => {
    if (!objectUrl) return;
    const a = document.createElement('a');
    a.href = objectUrl;
    a.download = `${title.replace(/[^a-z0-9]/gi, '-').toLowerCase()}.${isHtml ? 'html' : 'pdf'}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  // ── Print helper ─────────────────────────────────────────────────────────
  const handlePrint = () => {
    if (!objectUrl) return;
    const win = window.open(objectUrl, '_blank', 'width=900,height=700');
    if (!win) { setError('Allow pop-ups to print.'); return; }
    win.onload = () => { win.focus(); win.print(); };
  };

  return (
    <div
      className="fixed inset-0 z-[200] flex flex-col bg-[#071e55]/70 backdrop-blur-sm"
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      {/* ── Header bar ──────────────────────────────────────────────── */}
      <div className="flex items-center gap-3 px-4 py-3 bg-gradient-to-r from-[#071e55] to-[#075ccb] shadow-lg shrink-0">
        {/* Document icon */}
        <span className="grid w-8 h-8 place-items-center rounded-xl bg-white/15 text-white shrink-0">
          <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round"
              d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
          </svg>
        </span>

        <p className="text-white font-black text-sm truncate flex-1 min-w-0">{title}</p>

        {/* Action buttons */}
        <div className="flex items-center gap-2 shrink-0">
          <button onClick={handlePrint}
            className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white text-xs font-black transition">
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round"
                d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm1-4h4v5H10v-5z" />
            </svg>
            Print
          </button>
          <button onClick={handleDownload}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-500/80 hover:bg-sky-500 border border-sky-400/50 text-white text-xs font-black transition">
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
            </svg>
            Download
          </button>
          <button onClick={onClose}
            className="grid w-8 h-8 place-items-center rounded-xl bg-white/10 hover:bg-white/20 text-white text-xl leading-none transition"
            aria-label="Close">
            ×
          </button>
        </div>
      </div>

      {/* ── Content area ────────────────────────────────────────────── */}
      <div className="flex-1 overflow-hidden bg-[#edf2f7]">
        {error ? (
          <div className="flex flex-col items-center justify-center h-full gap-3 px-6 text-center">
            <p className="text-red-500 font-bold text-sm">{error}</p>
            <button onClick={onClose}
              className="px-4 py-2 rounded-xl bg-[#075ccb] text-white text-xs font-black">
              Close
            </button>
          </div>
        ) : loading || !objectUrl ? (
          <div className="flex items-center justify-center h-full">
            <div className="text-center">
              <div className="w-8 h-8 border-4 border-sky-400/30 border-t-sky-400 rounded-full animate-spin mx-auto mb-3" />
              <p className="text-[#075ccb] text-sm font-bold">Loading…</p>
            </div>
          </div>
        ) : (
          /* Render HTML or PDF in a sandboxed iframe */
          <iframe
            src={objectUrl}
            title={title}
            className="w-full h-full border-0 bg-white"
            sandbox="allow-same-origin allow-scripts allow-popups allow-forms allow-modals"
          />
        )}
      </div>
    </div>
  );
};

export default PdfViewerModal;
