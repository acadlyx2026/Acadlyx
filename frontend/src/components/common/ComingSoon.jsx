import { Rocket, Sparkles } from "lucide-react";

function ComingSoon({
  title = "Feature",
  description = "This feature is currently being developed.",
}) {
  return (
    <div className="coming-soon-container">
      <div className="coming-soon-card">
        {/* Icon */}
        <div className="coming-soon-icon">
          <Rocket size={34} />
        </div>

        {/* Badge */}
        <div className="coming-soon-badge">
          <Sparkles size={14} />
          <span>COMING SOON</span>
        </div>

        {/* Title */}
        <h1>{title}</h1>

        {/* Description */}
        <p className="coming-soon-description">{description}</p>

        {/* Message */}
        <div className="coming-soon-message">
          <span className="coming-soon-emoji">🚀</span>

          <div>
            <strong>Coming Soon</strong>

            <p>
              This feature is currently under development. We are working to
              bring it to Acadlyx soon.
            </p>
          </div>
        </div>

        {/* Footer */}
        <div className="coming-soon-footer">
          <span className="coming-soon-dot"></span>
          <span>Something exciting is on the way</span>
        </div>
      </div>
    </div>
  );
}

export default ComingSoon;
