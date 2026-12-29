function StatCard({
  title,
  value,
  icon,
  subtitle = "",
  trend = "",
  variant = "default",
  className = "",
}) {
  return (
    <div
      className={`acadlyx-stat-card acadlyx-stat-${variant} ${className}`}
    >
      <div className="acadlyx-stat-card-content">
        <div className="acadlyx-stat-information">
          <p className="acadlyx-stat-title">
            {title}
          </p>

          <h2 className="acadlyx-stat-value">
            {value ?? 0}
          </h2>

          {subtitle && (
            <span className="acadlyx-stat-subtitle">
              {subtitle}
            </span>
          )}

          {trend && (
            <span className="acadlyx-stat-trend">
              {trend}
            </span>
          )}
        </div>

        {icon && (
          <div className="acadlyx-stat-icon">
            {icon}
          </div>
        )}
      </div>
    </div>
  );
}

export default StatCard;