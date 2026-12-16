import type { GebetaMap3DRef } from '../components/GebetaMap3D';
import type { Coordinates } from '../hooks/useGeolocation';

export function addLocationMarker(
  mapRef: Pick<GebetaMap3DRef, 'addImageMarker' | 'clearMarkers'>,
  location: Coordinates,
  label: string = 'Your Location',
  markerIcon: string = '/pin.svg'
): void {
  mapRef.clearMarkers();

  mapRef.addImageMarker(
    location,
    markerIcon,
    [30, 30],
    () => {
      console.log('Marker clicked!');
    },
    10,
    `<b>${label}</b>`
  );
}
