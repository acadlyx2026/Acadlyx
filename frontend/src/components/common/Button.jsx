import React from "react";
import { Loader2 } from "lucide-react";

function Button({
  children,
  variant = "primary",
  size = "medium",
  type = "button",
  loading = false,
  disabled = false,
  icon = null,
  className = "",
  fullWidth = false,
  onClick,
  ...props
}) {
  const buttonClasses = [
    "acadlyx-button",
    `acadlyx-button-${variant}`,
    `acadlyx-button-${size}`,
    fullWidth ? "acadlyx-button-full" : "",
    loading ? "acadlyx-button-loading" : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <button
      type={type}
      className={buttonClasses}
      disabled={disabled || loading}
      onClick={onClick}
      {...props}
    >
      {loading ? (
        <Loader2 className="acadlyx-button-spinner" size={16} />
      ) : (
        icon
      )}

      <span>{children}</span>
    </button>
  );
}

export default Button;