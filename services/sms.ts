import * as SMS from 'expo-sms';

// WhatsApp API Configuration - Read from .env file
const WHATSAPP_API_URL = process.env.EXPO_PUBLIC_WHATSAPP_API_URL || '';
const WHATSAPP_API_KEY = process.env.EXPO_PUBLIC_WHATSAPP_API_KEY || '';

/**
 * Send emergency alert via WhatsApp
 * Uses template-based message with all evidence
 */
export const sendEmergencyWhatsApp = async (
  phoneNumber: string,
  userName: string,
  locationLink: string,
  audioUrl: string,
  videoUrl: string | null
): Promise<boolean> => {
  try {
    console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('📱 sendEmergencyWhatsApp() CALLED');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('Raw Input Phone:', phoneNumber);
    
    // Clean phone number - remove + and spaces ONLY
    // DO NOT remove country code - it needs to stay in the mobile field
    let cleanPhone = phoneNumber.replace(/^\+/, '').replace(/\s/g, '').trim();
    console.log('After removing + and spaces:', cleanPhone);
    console.log('Length:', cleanPhone.length);
    
    // Postman example: mobile="9195658XXXXX" is actually 91 + 95658XXXXX (12 digits total WITH country code)
    // So we keep the full number: 917303996196 (not removing the 91)
    console.log('\n✅ FINAL FORMAT FOR API (from Postman example):');
    console.log('   Postman shows: mobile="9195658XXXXX" = 12 digits WITH country code');
    console.log('   Our number:');
    console.log('     mobile: "' + cleanPhone + '" (12 digits WITH 91)');
    console.log('     country: "91" (separate field)');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    
    const countryCode = '91';
    
    console.log('\n📋 MESSAGE CONTENT:');
    console.log('   Name:', userName);
    console.log('   Location:', locationLink);
    console.log('   Audio:', audioUrl);
    console.log('   Video:', videoUrl || 'null');

    // Prepare WhatsApp template variables
    const templateVariables = [
      userName || 'User',                           // {{1}} - User name
      locationLink || 'Location not available',     // {{2}} - Location link
      audioUrl || 'Audio not available',            // {{3}} - Audio evidence
      videoUrl || 'Video not available'             // {{4}} - Video evidence
    ];

    // Create request payload - EXACT format as per new requirements
    const payload = [{
      templatename: 'alert1',
      mobile: cleanPhone,
      dvariables: templateVariables
    }];

    console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('🔄 SENDING WHATSAPP API REQUEST');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('📍 API URL:', WHATSAPP_API_URL);
    console.log('🔑 API Key:', WHATSAPP_API_KEY.substring(0, 8) + '...');
    console.log('\n📋 REQUEST HEADERS:');
    console.log('   X-API-KEY:', WHATSAPP_API_KEY);
    console.log('   Content-Type: application/json');
    console.log('\n📦 REQUEST BODY:');
    console.log(JSON.stringify(payload, null, 2));
    console.log('\n✅ templateVariables array:');
    console.log('   [0] Name:', templateVariables[0]);
    console.log('   [1] Location:', templateVariables[1]);
    console.log('   [2] Audio:', templateVariables[2]);
    console.log('   [3] Video:', templateVariables[3]);
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

    // Send to WhatsApp API
    const response = await fetch(WHATSAPP_API_URL, {
      method: 'POST',
      headers: {
        'X-API-KEY': WHATSAPP_API_KEY,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload)
    });

    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('📨 API RESPONSE RECEIVED');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('Status Code:', response.status);
    console.log('Status Text:', response.statusText);
    console.log('Headers:', {
      'content-type': response.headers.get('content-type'),
      'server': response.headers.get('server'),
      'date': response.headers.get('date')
    });
    
    // Parse response
    let responseData;
    let responseText = '';
    try {
      responseText = await response.text();
      console.log('Raw Response:', responseText);
      
      if (responseText) {
        responseData = JSON.parse(responseText);
      }
    } catch (e) {
      console.error('Failed to parse response:', e);
      responseData = null;
    }
    
    console.log('Parsed Response:', responseData);
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

    // Check if successful
    if (response.ok || response.status === 200 || response.status === 201 || response.status === 202) {
      console.log('✅ WhatsApp alert sent successfully!');
      console.log('   Response code:', response.status);
      return true;
    } else {
      console.error('❌ WhatsApp API error:');
      console.error('   Status:', response.status);
      console.error('   Response:', responseData || responseText);
      return false;
    }
  } catch (error) {
    console.error('❌ WhatsApp send error:', error);
    return false;
  }
};

/**
 * Send emergency alert via SMS (fallback if WhatsApp fails)
 * This is used as fallback when WhatsApp API fails
 */
export const sendEmergencySMS = async (
  phoneNumber: string,
  message: string
): Promise<boolean> => {
  try {
    // Check if SMS is available on device
    const isAvailable = await SMS.isAvailableAsync();
    
    if (!isAvailable) {
      console.log('❌ SMS not available on this device');
      return false;
    }

    // Clean phone number - remove + if present for SMS
    const cleanPhone = phoneNumber.replace(/^\+/, '').trim();
    
    console.log('📲 Sending fallback SMS to:', cleanPhone);
    console.log('📝 Message:', message);

    // Send SMS
    const result = await SMS.sendSMSAsync(
      [cleanPhone],
      message
    );

    console.log('✅ SMS sent successfully. Result:', result);
    return result.result === 'sent' || result.result === 'unknown'; // 'unknown' means it was processed
  } catch (error) {
    console.error('❌ SMS send error:', error);
    return false;
  }
};

/**
 * Generate SMS alert message (fallback - shorter than WhatsApp for txt length)
 */
export const generateSMSMessage = (locationLink: string, audioUrl: string): string => {
  const timestamp = new Date().toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
  });

  return `🚨 EMERGENCY ALERT 🚨\nI need IMMEDIATE help!\n\n📍 Location: ${locationLink}\n🎙️ Audio: ${audioUrl}\n⏰ Time: ${timestamp}\n\nPlease call authorities immediately!\n\nSent via Saheli Safety App`;
};
