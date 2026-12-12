import { useMemo, useState } from "react";
import { Download, Eye, Printer, X } from "lucide-react";
import { Button } from "@/components/kit";
import { printHtml } from "@/lib/print";
import { isChunkLoadError, reloadOnce } from "@/lib/lazy-retry";
import { buildVisitDocument, type VisitDocInput } from "@/shared/visit-document";

/**
 * Preview, Download visit report (a real, text-based "Veterinary Visit Summary & Prescription" PDF) and, for the
 * clinic, Print, for one visit.
 * The owner gets Preview and Download only; printing stays a clinic action.
 */
export function VisitDocActions({ input, allowPrint = false, className }: { input: VisitDocInput; allowPrint?: boolean; className?: string }) {
  const doc = useMemo(() => buildVisitDocument(input), [input]);
  const [preview, setPreview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const download = async () => {
    setBusy(true);
    setError(undefined);
    try {
      // Loaded on demand (the PDF engine is only needed here). A stale file after a deploy is retried by a reload.
      const [{ downloadSoapPdf }, { buildSoapPdfModel }] = await Promise.all([import("@/lib/soap-pdf"), import("@/shared/soap-pdf")]);
      downloadSoapPdf(buildSoapPdfModel(input));
    } catch (e) {
      if (isChunkLoadError(e) && reloadOnce()) return;
      setError(allowPrint ? "Could not make the PDF. Try again, or use Print and choose Save as PDF." : "Could not make the PDF. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={className}>
      <div className="flex flex-wrap gap-2">
        <Button variant="soft" onClick={() => setPreview(true)}><Eye className="size-4" /> Preview</Button>
        <Button variant="soft" loading={busy} onClick={download}><Download className="size-4" /> Download visit report</Button>
        {allowPrint && <Button variant="soft" onClick={() => printHtml(doc.html)}><Printer className="size-4" /> Print</Button>}
      </div>
      {error && <p role="alert" className="mt-2 text-xs text-destructive">{error}</p>}

      {preview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/50 p-0 sm:p-6" onClick={() => setPreview(false)}>
          <div role="dialog" aria-label="Visit summary preview" className="flex h-full w-full max-w-4xl flex-col overflow-hidden bg-card sm:rounded-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex flex-wrap items-center gap-2 border-b px-4 py-3">
              <h2 className="flex-1 text-base font-semibold">Visit summary</h2>
              <Button variant="soft" loading={busy} onClick={download}><Download className="size-4" /> Download PDF</Button>
              {allowPrint && <Button variant="soft" onClick={() => printHtml(doc.html)}><Printer className="size-4" /> Print</Button>}
              <button aria-label="Close preview" onClick={() => setPreview(false)} className="rounded-lg p-2 hover:bg-secondary"><X className="size-4" /></button>
            </div>
            {/* The document has no scripts and every value in it is escaped; the sandbox is a second lock. */}
            <iframe title="Visit summary" sandbox="" srcDoc={doc.html} className="min-h-0 w-full flex-1 bg-[#e7e2d6]" />
            {error && <p role="alert" className="border-t px-4 py-2 text-xs text-destructive">{error}</p>}
          </div>
        </div>
      )}
    </div>
  );
}
