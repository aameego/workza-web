import { useState, type ReactNode } from "react";
import type { UseQueryResult } from "@tanstack/react-query";
import { Button, Modal, cn } from "../../design-system";
import type { CorrectionRequest } from "../../services/profileService";
import { fmtDate, orText } from "./profileViewModel";

const STATUS: Record<CorrectionRequest["status"], { text: string; tone: string }> = {
  Pending: { text: "Pending · HR review required", tone: "text-[#9c5c08]" },
  Approved: { text: "Approved · Profile updated", tone: "text-[#12b76a]" },
  Rejected: { text: "Rejected by HR", tone: "text-[#d92d20]" },
};

/** Figma 359:60766 (web) / 359:62432 (mobile): the employee's correction requests. */
export default function ProfileCorrections({ query }: { query: UseQueryResult<CorrectionRequest[]> }) {
  const [viewing, setViewing] = useState<CorrectionRequest | null>(null);
  const rows = query.data || [];
  const pending = rows.filter((r) => r.status === "Pending").length;
  const empty = query.isLoading ? "Loading requests…" : query.isError ? "Could not load your requests." : "You have not raised any correction requests.";

  const statusText = (r: CorrectionRequest) => (
    <span className={cn("text-xs leading-[18px] font-semibold", STATUS[r.status].tone)}>{STATUS[r.status].text}</span>
  );
  const viewButton = (r: CorrectionRequest, className: string) => (
    <Button variant="secondary" className={className} onClick={() => setViewing(r)}>
      View request
    </Button>
  );

  return (
    <section className="flex flex-col gap-4 rounded-wz-md border border-wz-border bg-white p-5 max-md:p-4">
      <div className="flex flex-col gap-1">
        <h2 className="m-0 text-xl leading-[30px] font-semibold text-wz-heading">My correction requests</h2>
        <p className="m-0 text-[13px] leading-5 text-wz-text-muted">
          Track identity and bank corrections sent to HR. Existing profile details stay unchanged until HR approves your request.
        </p>
      </div>
      {pending ? (
        <span className="rounded-[4px] bg-[#ecf2fc] p-2 text-[11px] leading-[17px] font-semibold text-wz-primary">
          {pending} request{pending === 1 ? "" : "s"} awaiting HR review
        </span>
      ) : null}

      {rows.length === 0 ? (
        <p className={cn("m-0 py-8 text-center text-sm", query.isError ? "text-wz-error" : "text-wz-text-muted")}>{empty}</p>
      ) : (
        <>
          {/* Web table */}
          <div className="overflow-x-auto max-md:hidden">
            <table className="w-full min-w-[760px] border-collapse text-left text-xs leading-[18px] text-wz-heading">
              <colgroup>
                {/* Figma column widths at 1120px: 160 / 250 / 200 / 180 / 330 */}
                {[14, 22, 18, 16, 30].map((w, i) => (
                  <col key={i} style={{ width: `${w}%` }} />
                ))}
              </colgroup>
              <thead>
                <tr className="bg-[#f8f9fa]">
                  {["Request", "Section / Field", "Requested value", "Submitted", "Status / Action"].map((h) => (
                    <th key={h} className="p-3 font-semibold">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r._id} className="border border-wz-border align-top">
                    <td className="p-3 font-semibold">{r.code}</td>
                    <td className="p-3 text-wz-text-muted">
                      <span className="block">{r.sectionLabel}</span>
                      <span className="block">{r.fieldLabel}</span>
                    </td>
                    <td className="p-3 break-all text-wz-text-muted">{r.requestedValue}</td>
                    <td className="p-3 text-wz-text-muted">{fmtDate(r.createdAt)}</td>
                    <td className="p-3">
                      <div className="flex flex-col items-start gap-2.5">
                        {statusText(r)}
                        {r.documentName ? <span className="text-[11px] leading-[16.5px] text-wz-text-muted">{r.documentName}</span> : null}
                        {viewButton(r, "h-10 min-h-10 w-[160px]")}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile cards */}
          <div className="flex flex-col gap-3 md:hidden">
            {rows.map((r) => (
              <div key={r._id} className="flex flex-col gap-4 rounded-wz-md border border-wz-border p-4">
                <dl className="m-0 flex flex-col gap-4 font-semibold">
                  {(
                    [
                      ["Request", r.code],
                      ["Section / Field", <>{r.sectionLabel}<br />{r.fieldLabel}</>],
                      ["Requested value", r.requestedValue],
                      ["Submitted", fmtDate(r.createdAt)],
                    ] as [string, ReactNode][]
                  ).map(([label, value]) => (
                    <div key={label} className="flex flex-col gap-1">
                      <dt className="text-[11px] leading-[17px] text-wz-text-muted">{label}</dt>
                      <dd className="m-0 text-[13px] leading-5 break-all text-wz-heading">{value}</dd>
                    </div>
                  ))}
                </dl>
                {statusText(r)}
                <p className="m-0 text-xs leading-[18px] text-wz-text-muted">
                  Current value: {orText(r.currentValue)}
                  {r.documentName ? ` · Supporting document: ${r.documentName}` : ""}
                </p>
                {viewButton(r, "w-full")}
              </div>
            ))}
          </div>
        </>
      )}

      {viewing ? <RequestDetails r={viewing} onClose={() => setViewing(null)} /> : null}
    </section>
  );
}

function RequestDetails({ r, onClose }: { r: CorrectionRequest; onClose: () => void }) {
  const items: [string, ReactNode][] = [
    ["Request", r.code],
    ["Section", r.sectionLabel],
    ["Field", r.fieldLabel],
    ["Current value", orText(r.currentValue)],
    ["Requested value", r.requestedValue],
    ["Reason", r.reason],
    [
      "Supporting document",
      r.documentUrl ? (
        <a href={r.documentUrl} target="_blank" rel="noreferrer" className="text-wz-primary">
          {r.documentName || "View document"}
        </a>
      ) : (
        orText(r.documentName)
      ),
    ],
    ["Submitted", fmtDate(r.createdAt)],
    ["Status", <span key="s" className={cn("font-semibold", STATUS[r.status].tone)}>{STATUS[r.status].text}</span>],
    ...(r.reviewNote ? ([["HR note", r.reviewNote]] as [string, ReactNode][]) : []),
  ];
  return (
    <Modal open title="Correction request" onClose={onClose}>
      <dl className="m-0 flex flex-col gap-3">
        {items.map(([label, value]) => (
          <div key={label} className="flex items-start gap-3">
            <dt className="w-[130px] shrink-0 text-[11px] font-semibold text-[#495057]">{label}</dt>
            <dd className="m-0 min-w-0 flex-1 text-xs break-words text-wz-heading">{value}</dd>
          </div>
        ))}
      </dl>
    </Modal>
  );
}
