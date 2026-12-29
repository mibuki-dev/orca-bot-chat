type LiveActivityIndicatorProps = {
  label: string;
};

export function LiveActivityIndicator({label}: LiveActivityIndicatorProps) {
  return (
    <span className="live-activity-indicator" role="status" aria-label={label} title={label}>
      <span className="live-activity-bar live-activity-bar-1" aria-hidden="true" />
      <span className="live-activity-bar live-activity-bar-2" aria-hidden="true" />
      <span className="live-activity-bar live-activity-bar-3" aria-hidden="true" />
    </span>
  );
}
