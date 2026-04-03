// Cloudinary Upload Service
// Uses credentials from .env file

const CLOUDINARY_CONFIG = {
  // Read from .env file (EXPO_PUBLIC_* variables are automatically available)
  cloud_name: process.env.EXPO_PUBLIC_CLOUDINARY_CLOUD_NAME || '',
  upload_preset: process.env.EXPO_PUBLIC_CLOUDINARY_UPLOAD_PRESET || '',
  
  // Set to true to use mock URLs when Cloudinary is not configured
  USE_MOCK_MODE: !process.env.EXPO_PUBLIC_CLOUDINARY_CLOUD_NAME || !process.env.EXPO_PUBLIC_CLOUDINARY_UPLOAD_PRESET,
};

export interface CloudinaryUploadResponse {
  public_id: string;
  secure_url: string;
  url: string;
  width?: number;
  height?: number;
}

/**
 * Upload audio file to Cloudinary
 * @param fileUri - Local file URI (file:// path) from recording
 * @param fileName - Name for the file
 * @returns Cloudinary secure URL
 */
export async function uploadAudioToCloudinary(
  fileUri: string,
  fileName: string
): Promise<string> {
  try {
    console.log('🚀 Starting audio upload:', fileUri);

    // MOCK MODE - for testing without real upload
    if (CLOUDINARY_CONFIG.USE_MOCK_MODE) {
      console.log('🎭 MOCK MODE - Returning local recording as evidence');
      // In mock mode, return the actual recording URI as proof of recording
      // This demonstrates the audio was captured
      return fileUri; // Return actual recorded file URI
    }

    // REAL UPLOAD MODE
    if (!CLOUDINARY_CONFIG.cloud_name || !CLOUDINARY_CONFIG.upload_preset) {
      throw new Error(
        '❌ Cloudinary not configured! Update services/cloudinary.ts with your credentials:\n' +
        '1. Sign up at https://cloudinary.com (free)\n' +
        '2. Get cloud_name from dashboard\n' +
        '3. Create unsigned upload preset in Settings\n' +
        '4. Replace values in cloudinary.ts'
      );
    }

    // Create FormData with actual audio file
    const formData = new FormData();
    formData.append('file', {
      uri: fileUri,
      type: 'audio/m4a',
      name: fileName,
    } as any);

    formData.append('upload_preset', CLOUDINARY_CONFIG.upload_preset);
    formData.append('resource_type', 'auto');
    formData.append('timestamp', Date.now().toString());

    // Upload to Cloudinary
    const uploadUrl = `https://api.cloudinary.com/v1_1/${CLOUDINARY_CONFIG.cloud_name}/auto/upload`;
    
    console.log('📤 Uploading actual recorded audio to Cloudinary...');

    const response = await fetch(uploadUrl, {
      method: 'POST',
      body: formData,
      headers: {
        'Accept': 'application/json',
      },
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({ error: 'Unknown error' }));
      console.error('❌ Cloudinary API error:', errorData);
      
      if (response.status === 401) {
        throw new Error(
          '❌ Authentication failed! Check your:\n' +
          '- cloud_name (is it correct?)\n' +
          '- upload_preset (does it exist and is it UNSIGNED?)\n' +
          'Visit: https://cloudinary.com/console/settings/upload'
        );
      }
      throw new Error(`Upload failed: ${response.status} - ${JSON.stringify(errorData)}`);
    }

    const data: CloudinaryUploadResponse = await response.json();
    console.log('✅ Audio uploaded successfully:', data.secure_url);

    return data.secure_url;
  } catch (error) {
    console.error('❌ Audio upload error:', error);
    throw error;
  }
}

/**
 * Upload video file to Cloudinary
 * @param fileUri - Local file URI (file:// path) from video recording
 * @param fileName - Name for the file
 * @returns Cloudinary secure URL
 */
export async function uploadVideoToCloudinary(
  fileUri: string,
  fileName: string
): Promise<string> {
  try {
    console.log('🎥 Starting video upload:', fileUri);
    console.log('📝 File name:', fileName);

    // MOCK MODE - for testing without real upload
    if (CLOUDINARY_CONFIG.USE_MOCK_MODE) {
      console.log('🎭 MOCK MODE - Returning mock video URL');
      return `https://res.cloudinary.com/demo/video/upload/saheli_video_${Date.now()}.mp4`;
    }

    // REAL UPLOAD MODE
    if (!CLOUDINARY_CONFIG.cloud_name || !CLOUDINARY_CONFIG.upload_preset) {
      throw new Error(
        '❌ Cloudinary not configured! Create upload preset first:\n' +
        '1. Visit https://cloudinary.com/console/settings/upload\n' +
        '2. Add preset named: saheli_emergency\n' +
        '3. Set Signing Mode to: Unsigned\n' +
        '4. Save and reload app'
      );
    }

    // Create FormData with actual video file
    const formData = new FormData();
    
    console.log('📦 Creating FormData with video file...');
    formData.append('file', {
      uri: fileUri,
      type: 'video/mp4',
      name: fileName,
    } as any);

    formData.append('upload_preset', CLOUDINARY_CONFIG.upload_preset);
    formData.append('resource_type', 'video');
    formData.append('timestamp', Date.now().toString());

    // Upload to Cloudinary
    const uploadUrl = `https://api.cloudinary.com/v1_1/${CLOUDINARY_CONFIG.cloud_name}/video/upload`;
    
    console.log('📹 Uploading video to Cloudinary...');
    console.log('🌐 Endpoint:', uploadUrl);
    console.log('⚙️ Config:', {
      cloud_name: CLOUDINARY_CONFIG.cloud_name,
      upload_preset: CLOUDINARY_CONFIG.upload_preset,
      resource_type: 'video',
    });

    const response = await fetch(uploadUrl, {
      method: 'POST',
      body: formData,
      headers: {
        'Accept': 'application/json',
      },
    });

    console.log('📊 Cloudinary response status:', response.status);

    if (!response.ok) {
      let errorData: any;
      try {
        errorData = await response.json();
      } catch {
        errorData = { error: 'Could not parse error response' };
      }
      
      console.error('❌ Cloudinary video upload error:', {
        status: response.status,
        statusText: response.statusText,
        error: errorData,
      });
      
      if (response.status === 401) {
        throw new Error(
          '❌ Authentication failed! Check your:\n' +
          '- cloud_name (is it correct?)\n' +
          '- upload_preset (does it exist and is it UNSIGNED?)\n' +
          'Visit: https://cloudinary.com/console/settings/upload'
        );
      }
      throw new Error(`Video upload failed: ${response.status} - ${JSON.stringify(errorData)}`);
    }

    const data: CloudinaryUploadResponse = await response.json();
    console.log('📊 Cloudinary response:', {
      public_id: data.public_id,
      secure_url: data.secure_url,
      width: data.width,
      height: data.height,
    });
    
    console.log('✅ Video uploaded successfully:', data.secure_url);

    return data.secure_url;
  } catch (error) {
    console.error('❌ Video upload error:', {
      message: error instanceof Error ? error.message : String(error),
      fileUri: fileUri.substring(0, 100), // Log first 100 chars
      fileName,
    });
    throw error;
  }
}

/**
 * Enable mock mode for testing without API key
 */
export function enableMockMode() {
  CLOUDINARY_CONFIG.USE_MOCK_MODE = true;
  console.log('🎭 Mock mode enabled - Using fake Cloudinary URLs');
}

/**
 * Disable mock mode for production
 */
export function disableMockMode() {
  CLOUDINARY_CONFIG.USE_MOCK_MODE = false;
  console.log('🔒 Production mode - Using real Cloudinary API');
}

/**
 * Get current Cloudinary config
 */
export function getCloudinaryConfig() {
  return {
    ...CLOUDINARY_CONFIG,
    // Don't expose sensitive data
    upload_preset: CLOUDINARY_CONFIG.upload_preset ? '***CONFIGURED***' : '***NOT SET***',
  };
}
