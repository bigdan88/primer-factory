import { useRef, useEffect } from "react";
export function Modal({
  children,
  label,
  close,
  extra = "",
}: {
  children: React.ReactNode;
  label: string;
  close: () => void;
  extra?: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    const last = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      el.close();
      document.body.style.overflow = last;
    };
  }, []);
  return (
    <dialog
      className={"mc-modal " + extra}
      aria-label={label}
      ref={dialog}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      {children}
    </dialog>
  );
}
