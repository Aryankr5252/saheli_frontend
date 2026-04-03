// WhatsApp Alert Service
import * as Linking from 'expo-linking';

export interface WhatsAppAlertData {
  recipientNumber?: string; // E.164 format: +919876543210
  locationLink: string;
  audioUrl: string;
  userMessage?: string;
}

/**
 * Generate emergency alert message
 * Makes sure URLs are properly formatted and clickable in WhatsApp
 */
export function generateAlertMessage(
  locationLink: string,
  audioUrl: string
): string {
  // locationLink example: https://maps.google.com/?q=28.7041,77.1025
  // audioUrl example: https://res.cloudinary.com/demo/video/upload/v1577836802/dog.mp4
  
  return `🚨 *EMERGENCY ALERT* 🚨

I need IMMEDIATE help! 

📍 *My Location:*
${locationLink}

🎙️ *Audio Evidence:*
${audioUrl}

⏰ *Time:* ${new Date().toLocaleString()}

*Please call authorities immediately!*

Sent via Saheli Safety App`;
}

/**
 * Share via WhatsApp with prefilled message
 * If no recipient number, shows message for manual sharing
 */
export async function shareViaWhatsApp(
  data: WhatsAppAlertData
): Promise<boolean> {
  try {
    const message = data.userMessage || generateAlertMessage(
      data.locationLink,
      data.audioUrl
    );

    // Better encoding for WhatsApp URLs
    // Replace special characters carefully for WhatsApp URL compatibility
    const encodedMessage = encodeURIComponent(message);

    if (data.recipientNumber) {
      // Format: +919876543210 (with country code)
      // Use https://wa.me/ for mobile WhatsApp
      const whatsappUrl = `https://wa.me/${data.recipientNumber}?text=${encodedMessage}`;
      console.log('📱 Opening WhatsApp with recipient:', data.recipientNumber);
      console.log('Message preview:', message);
      
      const canOpen = await Linking.canOpenURL(whatsappUrl);
      if (canOpen) {
        await Linking.openURL(whatsappUrl);
        return true;
      } else {
        console.warn('⚠️ WhatsApp app not available, trying web.whatsapp.com...');
        // Fallback to web.whatsapp.com (works in web browser)
        const webUrl = `https://web.whatsapp.com/send?phone=${data.recipientNumber}&text=${encodedMessage}`;
        await Linking.openURL(webUrl);
        return true;
      }
    } else {
      // Open WhatsApp general without specific contact
      // This opens "New Chat" dialog in WhatsApp
      const whatsappUrl = `whatsapp://send?text=${encodedMessage}`;
      
      const canOpen = await Linking.canOpenURL(whatsappUrl);
      if (canOpen) {
        await Linking.openURL(whatsappUrl);
        return true;
      } else {
        console.warn('⚠️ WhatsApp app not available, trying web fallback...');
        // Fallback to web.whatsapp.com
        const webUrl = `https://web.whatsapp.com/send?text=${encodedMessage}`;
        await Linking.openURL(webUrl);
        return true;
      }
    }
  } catch (error) {
    console.error('❌ WhatsApp share error:', error);
    throw error;
  }
}

/**
 * Get Emergency contacts from user data
 * Returns array of phone numbers in E.164 format
 */
export function getEmergencyContacts(contactNumbers: string[]): string[] {
  return contactNumbers
    .filter(Boolean)
    .map((num) => {
      // Ensure E.164 format: +91XXXXXXXXXX
      if (!num.startsWith('+')) {
        return `+91${num.replace(/\D/g, '').slice(-10)}`;
      }
      return num;
    });
}
