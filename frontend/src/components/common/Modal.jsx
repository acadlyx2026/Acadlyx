import { useEffect } from "react";
import { X } from "lucide-react";

function Modal({
  isOpen = false,
  onClose,
  title = "",
  children,
  footer = null,
  size = "medium",
  closeOnOverlay = true,
  showCloseButton = true,
  className = "",
}) {
  useEffect(() => {
    if (!isOpen) return;

    const handleEscape = (event) => {
      if (event.key === "Escape") {
        onClose?.();
      }
    };

    document.addEventListener("keydown", handleEscape);

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.removeEventListener("keydown", handleEscape);
      document.body.style.overflow = previousOverflow;
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const modalClasses = [
    "acadlyx-modal",
    `acadlyx-modal-${size}`,
    className,
  ]
    .filter(Boolean)
    .join(" ");

  const handleOverlayClick = (event) => {
    if (
      closeOnOverlay &&
      event.target === event.currentTarget
    ) {
      onClose?.();
    }
  };

  return (
    <div
      className="acadlyx-modal-overlay"
      onMouseDown={handleOverlayClick}
    >
      <div
        className={modalClasses}
        role="dialog"
        aria-modal="true"
        aria-labelledby="acadlyx-modal-title"
      >
        <div className="acadlyx-modal-header">
          <h2 id="acadlyx-modal-title">{title}</h2>

          {showCloseButton && (
            <button
              type="button"
              className="acadlyx-modal-close"
              onClick={onClose}
              aria-label="Close modal"
            >
              <X size={19} />
            </button>
          )}
        </div>

        <div className="acadlyx-modal-body">
          {children}
        </div>

        {footer && (
          <div className="acadlyx-modal-footer">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

export default Modal;