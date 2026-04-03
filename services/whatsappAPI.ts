// WhatsApp Backend Service - Send via WhatsApp Business API
// This sends messages server-side without user interaction
// Requires: WhatsApp Business Account + backend setup

/**
 * Send emergency alert via WhatsApp Business API (backend)
 * This bypasses the app UI and sends directly
 * 
 * @param recipientPhone - Phone number with country code (+91XXXXXXXXXX)
 * @param message - Message to send
 * @returns Success status
 */
export async function sendViaWhatsAppAPI(
  recipientPhone: string,
  message: string
): Promise<boolean> {
  try {
    console.log('🔄 Sending via WhatsApp Business API...');

    // Your backend endpoint that handles WhatsApp sending
    const backendUrl = 'http://YOUR_BACKEND_URL/api/send-whatsapp';
    // Example: http://192.168.1.100:5000/send-whatsapp (your local backend)
    // Or: https://your-backend.herokuapp.com/send-whatsapp

    const response = await fetch(backendUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer YOUR_API_KEY', // Optional - for security
      },
      body: JSON.stringify({
        phone: recipientPhone,
        message: message,
        timestamp: Date.now(),
      }),
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(`Backend error: ${error.message}`);
    }

    const result = await response.json();
    console.log('✅ Message sent via WhatsApp API:', result);
    return true;
  } catch (error) {
    console.error('❌ WhatsApp API send error:', error);
    // Fall back to opening WhatsApp app
    console.log('⚠️ Falling back to WhatsApp app open...');
    return false;
  }
}

/**
 * Simple backend endpoint template (Node.js/Express)
 * Add this to your saheli_backend/server.js:
 * 
 * const express = require('express');
 * const axios = require('axios');
 * 
 * app.post('/api/send-whatsapp', async (req, res) => {
 *   try {
 *     const { phone, message } = req.body;
 *     
 *     // Using WhatsApp Business API (requires business account)
 *     const whatsappApiUrl = `https://graph.instagram.com/v18.0/YOUR_PHONE_NUMBER_ID/messages`;
 *     
 *     const response = await axios.post(whatsappApiUrl, {
 *       messaging_product: 'whatsapp',
 *       recipient_type: 'individual',
 *       to: phone.replace('+', ''),
 *       type: 'text',
 *       text: {
 *         preview_url: true,
 *         body: message,
 *       },
 *     }, {
 *       headers: {
 *         'Authorization': `Bearer YOUR_WHATSAPP_BUSINESS_API_TOKEN`,
 *       },
 *     });
 *     
 *     res.json({ success: true, messageId: response.data.messages[0].id });
 *   } catch (error) {
 *     console.error('WhatsApp API error:', error);
 *     res.status(500).json({ success: false, message: error.message });
 *   }
 * });
 * 
 * Then call: http://localhost:5000/api/send-whatsapp
 */
