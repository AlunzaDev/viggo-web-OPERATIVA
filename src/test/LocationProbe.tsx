import { useLocation } from "react-router-dom";

/** Hidden current path and query, read by renderWithProviders().currentLocation. */
export function LocationProbe() {
  const location = useLocation();
  return <output data-testid="test-location" hidden>{location.pathname + location.search}</output>;
}
