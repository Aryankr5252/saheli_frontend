import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { storage } from './firebase';
import * as FileSystem from 'expo-file-system/legacy';

/**
 * Upload audio file to Firebase Storage and get shareable URL
 * @param fileUri - Local file URI (file:// path) from recording
 * @param fileName - Name for the file
 * @returns Firebase Storage download URL (shareable link)
 */
export async function uploadAudioToStorage(
  fileUri: string,
  fileName: string
): Promise<string> {
  try {
    if (!storage) {
      throw new Error('Firebase Storage not initialized');
    }

    console.log('📤 Uploading audio to Firebase Storage...');
    console.log('📁 File URI:', fileUri);
    console.log('📝 File name:', fileName);

    // Read the file as base64
    const base64Data = await FileSystem.readAsStringAsync(fileUri, {
      encoding: 'base64',
    });

    // Convert base64 to blob
    const blob = new Blob([Buffer.from(base64Data, 'base64')], {
      type: 'audio/m4a',
    }) as any;

    // Create storage reference with timestamp to make it unique
    const timestamp = Date.now();
    const storageFileName = `emergency_alerts/${timestamp}_${fileName}`;
    const storageRef = ref(storage, storageFileName);

    console.log('🚀 Uploading to:', storageFileName);

    // Upload file to Firebase Storage
    const uploadResult = await uploadBytes(storageRef, blob);

    console.log('✅ Upload successful:', uploadResult.metadata.fullPath);

    // Get download URL (public, shareable link)
    const downloadUrl = await getDownloadURL(uploadResult.ref);

    console.log('🔗 Download URL:', downloadUrl);
    console.log('✅ Audio is now shareable! Link can be accessed via SMS');

    return downloadUrl;
  } catch (error) {
    console.error('❌ Storage upload error:', error);
    throw error;
  }
}

/**
 * Generate a public download URL for a stored file
 * This is useful if you already know the file path
 */
export async function getAudioDownloadURL(filePath: string): Promise<string> {
  try {
    if (!storage) {
      throw new Error('Firebase Storage not initialized');
    }

    const storageRef = ref(storage, filePath);
    const downloadUrl = await getDownloadURL(storageRef);
    return downloadUrl;
  } catch (error) {
    console.error('❌ Failed to get download URL:', error);
    throw error;
  }
}

/**
 * Upload video file to Firebase Storage and get shareable URL
 * @param fileUri - Local file URI (file:// path) from recording
 * @param fileName - Name for the file (e.g., "emergency_video.mp4")
 * @returns Firebase Storage download URL (shareable link)
 */
export async function uploadVideoToStorage(
  fileUri: string,
  fileName: string
): Promise<string> {
  try {
    if (!storage) {
      throw new Error('Firebase Storage not initialized');
    }

    console.log('📤 Uploading video to Firebase Storage...');
    console.log('📁 File URI:', fileUri);
    console.log('📝 File name:', fileName);

    // Read the file as base64
    const base64Data = await FileSystem.readAsStringAsync(fileUri, {
      encoding: 'base64',
    });

    // Convert base64 to blob for video
    const blob = new Blob([Buffer.from(base64Data, 'base64')], {
      type: 'video/mp4',
    }) as any;

    // Create storage reference with timestamp to make it unique
    const timestamp = Date.now();
    const storageFileName = `emergency_alerts/${timestamp}_${fileName}`;
    const storageRef = ref(storage, storageFileName);

    console.log('🚀 Uploading to:', storageFileName);

    // Upload file to Firebase Storage
    const uploadResult = await uploadBytes(storageRef, blob);

    console.log('✅ Video upload successful:', uploadResult.metadata.fullPath);

    // Get download URL (public, shareable link)
    const downloadUrl = await getDownloadURL(uploadResult.ref);

    console.log('🔗 Video download URL:', downloadUrl);
    console.log('✅ Video is now shareable! Link can be accessed via SMS');

    return downloadUrl;
  } catch (error) {
    console.error('❌ Video storage upload error:', error);
    throw error;
  }
}
