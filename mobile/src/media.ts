import * as ImagePicker from 'expo-image-picker';
import { showAlert } from './feedback';

/** Take a photo or pick one from the gallery. Returns the picture address, or null if cancelled. */
export async function getPhoto(source: 'camera' | 'library', opts?: { square?: boolean }): Promise<string | null> {
  try {
    if (source === 'camera') {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) {
        showAlert('Camera is off', 'Please allow camera access in your phone settings to take a photo.');
        return null;
      }
      const r = await ImagePicker.launchCameraAsync({ allowsEditing: !!opts?.square, aspect: opts?.square ? [1, 1] : undefined, quality: 0.7 });
      return r.canceled ? null : r.assets[0].uri;
    }
    const r = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: !!opts?.square,
      aspect: opts?.square ? [1, 1] : undefined,
      quality: 0.7,
    });
    return r.canceled ? null : r.assets[0].uri;
  } catch {
    showAlert('Could not open photos', 'Something went wrong. Please try again.');
    return null;
  }
}
