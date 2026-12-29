import { LoaderCircle } from "lucide-react";

function Loader({
  size = "medium",
  text = "Loading...",
  fullScreen = false,
  className = "",
}) {
  const loaderClasses = [
    "acadlyx-loader",
    `acadlyx-loader-${size}`,
    fullScreen ? "acadlyx-loader-fullscreen" : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div
      className={loaderClasses}
      role="status"
      aria-live="polite"
    >
      <LoaderCircle className="acadlyx-loader-icon" />

      {text && (
        <span className="acadlyx-loader-text">
          {text}
        </span>
      )}
    </div>
  );
}

export default Loader;