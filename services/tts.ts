import * as Speech from 'expo-speech';

export interface TTSOptions {
  rate?: number;
  pitch?: number;
  language?: string;
}

class TextToSpeechService {
  async speak(text: string, options?: TTSOptions) {
    try {
      const defaultOptions: TTSOptions = {
        rate: 1,
        pitch: 1.1,
        language: 'en',
        ...options,
      };

      // Check if Speech is available
      const isAvailable = await Speech.isSpeakingAsync();

      // Stop any ongoing speech
      if (isAvailable) {
        await Speech.stop();
      }

      // Speak the text
      await Speech.speak(text, {
        rate: defaultOptions.rate,
        pitch: defaultOptions.pitch,
        language: defaultOptions.language,
      });
    } catch (error) {
      console.error('TTS Error:', error);
    }
  }

  async stop() {
    try {
      await Speech.stop();
    } catch (error) {
      console.error('TTS Stop Error:', error);
    }
  }

  async isSpeaking() {
    try {
      return await Speech.isSpeakingAsync();
    } catch (error) {
      console.error('TTS Check Error:', error);
      return false;
    }
  }
}

export const ttsService = new TextToSpeechService();
