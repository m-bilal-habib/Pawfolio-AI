import { clinicContact, type ReportClinic } from "@/shared/report-kit/rules.ts";
import type { Doctor } from "@/shared/schemas";

/**
 * The top of the visit report as the clinic's details stand now (the PDF and the printable page draw the same
 * header). Updates while the form is edited.
 */
export function LetterheadPreview({ clinic, doctor }: { clinic: ReportClinic; doctor?: Doctor }) {
  const contact = clinicContact(clinic);
  const reg = clinic.registrationNo?.trim();
  const code = clinic.clinicCode?.trim();
  const lines = doctor ? [doctor.qualifications, doctor.specialization, doctor.designation, doctor.registrationNo && `PVMC Reg. # ${doctor.registrationNo}`].filter(Boolean) : [];
  return (
    <figure aria-label="Report letterhead preview" className="overflow-hidden rounded-xl border bg-white p-3 text-[#21262f] shadow-sm">
      <div className="flex items-center justify-between gap-3 rounded bg-[#1b335c] px-3 py-2.5 text-white">
        <div className="min-w-0">
          <div className="truncate text-base font-bold uppercase tracking-wide">{clinic.name?.trim() || "Clinic name"}</div>
          {clinic.tagline?.trim() && <div className="truncate text-[11px] italic text-[#dbe5f5]">{clinic.tagline}</div>}
        </div>
        {(reg || code) && (
          <div className="shrink-0 text-right text-[11px] leading-snug">
            {reg && <div><b>PVMC Reg. #</b> {reg}</div>}
            {code && <div><b>Clinic ID:</b> {code}</div>}
          </div>
        )}
      </div>
      {doctor && (
        <div className="mt-2 flex justify-between gap-3">
          <div className="min-w-0 text-[11px] leading-snug">
            <div className="text-sm font-bold text-[#1b335c]">{doctor.name}</div>
            {lines.map((l) => <div key={l}>{l}</div>)}
          </div>
          {(doctor.urduName || doctor.urduDetails) && (
            <div dir="rtl" lang="ur" className="min-w-0 text-right" style={{ fontFamily: '"Noto Naskh Arabic","Noto Nastaliq Urdu","Segoe UI",serif' }}>
              {doctor.urduName && <div className="text-base text-[#1b335c]">{doctor.urduName}</div>}
              {doctor.urduDetails && <div className="text-xs leading-relaxed">{doctor.urduDetails}</div>}
            </div>
          )}
        </div>
      )}
      {contact.length > 0 && (
        <div className="mt-2 border-b-2 border-[#1b335c] pb-1.5 text-[11px] text-[#616b7d]">
          {contact.map((c, i) => (
            <span key={c.label}>
              {i > 0 && <span className="mx-1.5 text-[#d1d8e5]">|</span>}
              <b className="text-[#21262f]">{c.label}:</b> {c.value}
            </span>
          ))}
        </div>
      )}
      <figcaption className="mt-2 rounded bg-[#f0f4fb] py-1 text-center text-[11px] font-bold uppercase tracking-wide text-[#1b335c]">
        Veterinary Patient Report &amp; Visit Summary
      </figcaption>
    </figure>
  );
}
