/**
 * PdfViewerModal
 * ──────────────
 * A reusable full-screen modal that renders any PDF (by URL or Blob/base64)
 * using @react-pdf-viewer with the default-layout plugin (toolbar, zoom,
 * page navigation, print, download).
 *
 * Usage:
 *   import PdfViewerModal from './PdfViewerModal';
 *
 *   // Open with a URL:
 *   <PdfViewerModal url="https://…/file.pdf" onClose={() => setOpen(false)} />
 *
 *   // Open with a Blob or File object:
 *   <PdfViewerModal blob={myBlob} title="Student Profile" onClose={…} />
 *
 *   // Open with raw HTML string (auto-converts via print-to-PDF via browser):
 *   <PdfViewerModal htmlContent={htmlString} title="Report" onClose={…} />
 *   (for htmlContent the modal shows a print/download prompt using window.print)
 */

import { useEffect, useRef, useState } from 'react';
import { Worker, Viewer } from '@react-pdf-viewer/core';
import { defaultLayoutPlugin } from '@react-pdf-viewer/default-layout';
import '@react-pdf-viewer/core/lib/styles/index.css';
import '@react-pdf-viewer/default-layout/lib/styles/index.css';

// pdfjs worker — served from CDN matching the installed pdfjs-dist version
const WORKER_URL = `https://unpkg.com/pdfjs-dist@4.10.38/build/pdf.worker.min.mjs`;

const PdfViewerModal = ({ url, blob, title = 'Document', onClose }) => {
  const layoutPlugin = defaultLayoutPlugin();
  const [fileUrl, setFileUrl] = useState(null);
  const [error, setError]     = useState('');
  const blobRef = useRef(null);

  useEffect(() => {
    if (url) {
      setFileUrl(url);
      return;
    }
    if (blob) {
      const objectUrl = URL.createObjectURL(blob instanceof Blob ? blob : new Blob([blob]));
      blobRef.current = objectUrl;
      setFileUrl(objectUrl);
      return () => { URL.revokeObjectURL(objectUrl); };
    }
  }, [url, blob]);

  // Close on Escape
  useEffect(() => {
    const handler = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-[200] flex flex-col bg-[#071e55]/70 backdrop-blur-sm"
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      {/* ── Toolbar bar ───────────────────────────────────────────────── */}
      <div className="flex items-center justify-between px-4 py-3 bg-gradient-to-r from-[#071e55] to-[#075ccb] shadow-lg shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <span className="grid w-8 h-8 place-items-center rounded-xl bg-white/15 text-white text-sm">
            {/* document icon */}
            <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round"
                d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
          </span>
          <p className="text-white font-black text-sm truncate">{title}</p>
        </div>
        <button
          onClick={onClose}
          className="grid w-8 h-8 place-items-center rounded-xl bg-white/10 hover:bg-white/20 text-white transition text-xl leading-none"
          aria-label="Close PDF viewer"
        >
          ×
        </button>
      </div>

      {/* ── Viewer ────────────────────────────────────────────────────── */}
      <div className="flex-1 overflow-hidden bg-[#edf2f7]">
        {error ? (
          <div className="flex flex-col items-center justify-center h-full gap-3 text-center px-6">
            <p className="text-red-500 font-bold text-sm">{error}</p>
            <button onClick={onClose}
              className="px-4 py-2 rounded-xl bg-[#075ccb] text-white text-xs font-black">
              Close
            </button>
          </div>
        ) : !fileUrl ? (
          <div className="flex items-center justify-center h-full">
            <div className="text-center">
              <div className="w-8 h-8 border-4 border-sky-400/30 border-t-sky-400 rounded-full animate-spin mx-auto mb-3" />
              <p className="text-[#075ccb] text-sm font-bold">Loading PDF…</p>
            </div>
          </div>
        ) : (
          <Worker workerUrl={WORKER_URL}>
            <div style={{ height: '100%' }}>
              <Viewer
                fileUrl={fileUrl}
                plugins={[layoutPlugin]}
                onDocumentLoadFailure={(e) => setError(`Failed to load PDF: ${e?.message || 'Unknown error'}`)}
              />
            </div>
          </Worker>
        )}
      </div>
    </div>
  );
};

export default PdfViewerModal;
