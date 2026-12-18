import { useState } from "react";
import { Headset } from "lucide-react";
import { readSessionUser } from "../../layouts/sessionUser";
import { RaiseTicketModal } from "./SupportModals";
import { isSupportDesk } from "./supportViewModel";

/** Figma floating "HR Help Desk" tab on the right edge of every screen. */
export default function HelpDeskButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        aria-label="HR Help Desk"
        title="HR Help Desk"
        onClick={() => setOpen(true)}
        className="fixed right-0 bottom-[16%] z-30 inline-flex h-[54px] w-[72px] cursor-pointer items-center justify-center rounded-l-wz-md border-0 bg-wz-primary text-white shadow-[0_4px_14px_rgba(15,23,42,0.18)] hover:brightness-110 max-md:h-11 max-md:w-[60px]"
      >
        <Headset size={20} aria-hidden />
      </button>
      {open ? <RaiseTicketModal onBehalf={isSupportDesk(readSessionUser())} onClose={() => setOpen(false)} /> : null}
    </>
  );
}
