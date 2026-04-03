// Location Service for Emergency Alerts
import * as Location from 'expo-location';

export interface LocationData {
  latitude: number;
  longitude: number;
  accuracy: number | null;
  altitude: number | null;
  heading: number | null;
  speed: number | null;
}

/**
 * Request location permission
 */
export async function requestLocationPermission(): Promise<boolean> {
  try {
    const { status } = await Location.requestForegroundPermissionsAsync();
    console.log('📍 Location permission status:', status);
    return status === 'granted';
  } catch (error) {
    console.error('❌ Location permission error:', error);
    return false;
  }
}

/**
 * Get current device location
 */
export async function getCurrentLocation(): Promise<LocationData | null> {
  try {
    const hasPermission = await requestLocationPermission();
    if (!hasPermission) {
      console.error('❌ Location permission denied');
      return null;
    }

    console.log('📍 Fetching current location...');
    const location = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.Balanced,
    });

    const data: LocationData = {
      latitude: location.coords.latitude,
      longitude: location.coords.longitude,
      accuracy: location.coords.accuracy,
      altitude: location.coords.altitude,
      heading: location.coords.heading,
      speed: location.coords.speed,
    };

    console.log('✅ Location captured:', data);
    return data;
  } catch (error) {
    console.error('❌ Get location error:', error);
    return null;
  }
}

/**
 * Generate Google Maps link from coordinates
 * Working format that opens in browser/maps app
 */
export function generateGoogleMapsLink(latitude: number, longitude: number): string {
  // Format: https://maps.google.com/?q=LAT,LONG works better
  // Alternative: https://www.google.com/maps/search/LAT,LONG/
  return `https://maps.google.com/?q=${latitude.toFixed(8)},${longitude.toFixed(8)}`;
}

/**
 * Generate a human-readable address-like text from coordinates
 */
export function formatLocationText(location: LocationData): string {
  return `📍 Lat: ${location.latitude.toFixed(6)}, Long: ${location.longitude.toFixed(6)}`;
}
