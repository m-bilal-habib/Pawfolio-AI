import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, Eye, Printer, X } from "lucide-react";
import { useClinic } from "@/app/clinic-context";
import { useData } from "@/app/providers";
import { Button } from "@/components/kit";
import { printHtml } from "@/lib/print";
import { isChunkLoadError, reloadOnce } from "@/lib/lazy-retry";
import { urduFontHref } from "@/lib/urdu-font";
import { buildVisitReportFor, visitReportPage, type VisitDocInput } from "@/shared/visit-document";

/**
 * Preview, Download visit report (a real, text-based "Veterinary Patient Report & Visit Summary" PDF) and, for the
 * clinic, Print, for one visit. The doctor's letterhead details come from the visit's doctor profile, archived
 * profiles included.
 */
export function VisitDocActions({ input, allowPrint = false, className }: { input: VisitDocInput; allowPrint?: boolean; className?: string }) {
  const data = useData();
  const qc = useQueryClient();
  const { clinicId } = useClinic();
  const doctorId = input.visit.doctorId;
  const doctorsQuery = { queryKey: ["doctors", clinicId, "all"], queryFn: () => data.listDoctors({ includeArchived: true }), staleTime: 60_000 };
  const doctors = useQuery({ ...doctorsQuery, enabled: !!doctorId });
  const doctor = doctorId ? doctors.data?.find((d) => d.id === doctorId) : undefined;

  const report = useMemo(() => buildVisitReportFor({ ...input, doctor }), [input, doctor]);
  const html = useMemo(() => visitReportPage(report, urduFontHref()), [report]);
  const [preview, setPreview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const download = async () => {
    setBusy(true);
    setError(undefined);
    try {
      // The doctor's profile must be on the PDF: wait for it when it is still loading.
      const list = doctorId ? await qc.ensureQueryData(doctorsQuery).catch(() => doctors.data ?? []) : [];
      const final = doctorId ? buildVisitReportFor({ ...input, doctor: list.find((d) => d.id === doctorId) }) : report;
      // Loaded on demand (the PDF engine is only needed here). A stale file after a deploy is retried by a reload.
      const { downloadVisitReportPdf } = await import("@/lib/visit-report-pdf");
      await downloadVisitReportPdf(final);
    } catch (e) {
      if (isChunkLoadError(e) && reloadOnce()) return;
      setError(allowPrint ? "Could not make the PDF. Check the connection and try again, or use Print and choose Save as PDF." : "Could not make the PDF. Check the connection and try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={className}>
      <div className="flex flex-wrap gap-2">
        <Button variant="soft" onClick={() => setPreview(true)}><Eye className="size-4" /> Preview</Button>
        <Button variant="soft" loading={busy} onClick={download}><Download className="size-4" /> Download visit report</Button>
        {allowPrint && <Button variant="soft" onClick={() => printHtml(html)}><Printer className="size-4" /> Print</Button>}
      </div>
      {error && <p role="alert" className="mt-2 text-xs text-destructive">{error}</p>}

      {preview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/50 p-0 sm:p-6" onClick={() => setPreview(false)}>
          <div role="dialog" aria-label="Visit report preview" className="flex h-full w-full max-w-4xl flex-col overflow-hidden bg-card sm:rounded-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex flex-wrap items-center gap-2 border-b px-4 py-3">
              <h2 className="flex-1 text-base font-semibold">Visit report · Ref {report.ref}</h2>
              <Button variant="soft" loading={busy} onClick={download}><Download className="size-4" /> Download PDF</Button>
              {allowPrint && <Button variant="soft" onClick={() => printHtml(html)}><Printer className="size-4" /> Print</Button>}
              <button aria-label="Close preview" onClick={() => setPreview(false)} className="rounded-lg p-2 hover:bg-secondary"><X className="size-4" /></button>
            </div>
            {/* The page has no scripts and every value in it is escaped. Scripts stay blocked; same origin only lets it load the app's Urdu font. */}
            <iframe title="Visit report" sandbox="allow-same-origin" srcDoc={html} className="min-h-0 w-full flex-1 bg-[#e9edf3]" />
            {error && <p role="alert" className="border-t px-4 py-2 text-xs text-destructive">{error}</p>}
          </div>
        </div>
      )}
    </div>
  );
}
