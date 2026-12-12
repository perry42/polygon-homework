interface MapStatusBannerProps {
  isLoading: boolean;
  errorMessage: string | null;
  onRetry: () => void;
}

export function MapStatusBanner({ isLoading, errorMessage, onRetry }: MapStatusBannerProps) {
  if (errorMessage) {
    return (
      <div className="map-banner map-banner--error" role="alert">
        <span>Could not load map data. {errorMessage}</span>
        <button type="button" className="btn btn--secondary" onClick={onRetry}>
          Retry
        </button>
      </div>
    );
  }
  if (isLoading) {
    return (
      <div className="map-banner" role="status">
        Loading map data...
      </div>
    );
  }
  return null;
}
