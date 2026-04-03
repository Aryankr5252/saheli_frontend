/**
 * Voice Listener Service
 * 
 * Stores code word and provides helper functions for voice-based SOS trigger
 * Note: Speech-to-text functionality requires cloud API (Google, AWS, or OpenAI)
 */

import { Audio } from 'expo-av';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { CodeWord } from '../types';

interface VoiceListenerConfig {
  onCodeWordDetected: () => void;
  onListeningStart: () => void;
  onListeningEnd: () => void;
  onError: (error: string) => void;
  codeWord: string | null;
}

interface VoiceListenerInstance {
  isListening: boolean;
  isStopped: boolean;
  config: VoiceListenerConfig;
  listeningTimeout: NodeJS.Timeout | null;
  retryCount: number;
  maxRetries: number;
}

let voiceListenerInstance: VoiceListenerInstance | null = null;

/**
 * Initialize voice listening
 * Sets up audio for potential voice-based triggers
 */
export const initVoiceListener = async (config: VoiceListenerConfig) => {
  try {
    console.log('🎤 Initializing voice listener...');

    // Request permission
    const audioPermission = await Audio.getPermissionsAsync();
    if (!audioPermission.granted) {
      console.log('📱 Requesting microphone permission...');
      const result = await Audio.requestPermissionsAsync();
      if (!result.granted) {
        throw new Error('Microphone permission denied');
      }
    }

    // Setup audio mode
    await Audio.setAudioModeAsync({
      allowsRecordingIOS: true,
      playsInSilentModeIOS: true,
      shouldDuckAndroid: true,
      staysActiveInBackground: false,
    });

    // Create listener instance
    voiceListenerInstance = {
      isListening: false,
      isStopped: false,
      config,
      listeningTimeout: null,
      retryCount: 0,
      maxRetries: 3,
    };

    console.log('✅ Voice listener initialized');
    return voiceListenerInstance;
  } catch (err: any) {
    console.error('❌ Failed to initialize voice listener:', err.message);
    config.onError(`Initialization failed: ${err.message}`);
    throw err;
  }
};

/**
 * Start listening for code word
 * Note: Currently just sets up audio. Full speech-to-text requires cloud API.
 */
export const startVoiceListener = async () => {
  try {
    if (!voiceListenerInstance) {
      throw new Error('Voice listener not initialized');
    }

    if (voiceListenerInstance.isListening) {
      console.log('⚠️ Already listening');
      return;
    }

    console.log('🎤 Starting voice listening...');
    voiceListenerInstance.isListening = true;
    voiceListenerInstance.isStopped = false;
    voiceListenerInstance.retryCount = 0;

    // Notify listening started
    voiceListenerInstance.config.onListeningStart();

    // Set a timeout for continuous listening (30 seconds at a time)
    if (voiceListenerInstance) {
      const timeoutId = setTimeout(() => {
        if (voiceListenerInstance && voiceListenerInstance.isListening) {
          console.log('⏱️ Listening timeout - pausing...');
          voiceListenerInstance.config.onListeningEnd();
          voiceListenerInstance.isListening = false;
          resumeListening(voiceListenerInstance);
        }
      }, 30000);

      voiceListenerInstance.listeningTimeout = timeoutId;
    }

    console.log('✅ Voice listener started');
  } catch (err: any) {
    if (voiceListenerInstance) {
      voiceListenerInstance.isListening = false;
      const errorMsg = err?.message || String(err);
      console.error('❌ Failed to start voice listener:', errorMsg);
      voiceListenerInstance.config.onError(`Start failed: ${errorMsg}`);
    }
  }
};

/**
 * Resume listening (used internally for continuous listening)
 */
const resumeListening = async (instance: VoiceListenerInstance) => {
  try {
    if (instance.isStopped) {
      console.log('⚠️ Listener stopped, not resuming');
      return;
    }

    // Clear old timeout
    if (instance.listeningTimeout) {
      clearTimeout(instance.listeningTimeout);
    }

    // Small delay before restarting
    await new Promise(resolve => setTimeout(resolve, 500));

    // Restart listening
    if (!instance.isStopped) {
      instance.isListening = true;
      instance.config.onListeningStart();

      // Set new timeout
      const timeoutId = setTimeout(() => {
        if (instance && instance.isListening && !instance.isStopped) {
          console.log('⏱️ Listening timeout - pausing...');
          instance.config.onListeningEnd();
          instance.isListening = false;
          resumeListening(instance);
        }
      }, 30000);

      instance.listeningTimeout = timeoutId;

      console.log('🔄 Listening resumed');
    }
  } catch (err) {
    console.error('Error resuming listening:', err);
    if (instance) {
      instance.config.onError('Failed to resume listening');
    }
  }
};

/**
 * Stop listening for code word
 */
export const stopVoiceListener = async () => {
  try {
    if (!voiceListenerInstance) {
      console.log('⚠️ Listener not initialized');
      return;
    }

    console.log('🛑 Stopping voice listener...');

    // Set stopped flag
    voiceListenerInstance.isStopped = true;
    voiceListenerInstance.isListening = false;

    // Clear timeout
    if (voiceListenerInstance.listeningTimeout) {
      clearTimeout(voiceListenerInstance.listeningTimeout);
      voiceListenerInstance.listeningTimeout = null;
    }

    // Notify listening stopped
    voiceListenerInstance.config.onListeningEnd();

    // Reset audio mode
    try {
      await Audio.setAudioModeAsync({
        allowsRecordingIOS: true,
        playsInSilentModeIOS: true,
        shouldDuckAndroid: true,
        staysActiveInBackground: false,
      });
    } catch (err) {
      console.warn('⚠️ Error resetting audio mode:', err);
    }

    console.log('✅ Voice listener stopped');
  } catch (err: any) {
    console.error('❌ Failed to stop voice listener:', err.message);
  }
};

/**
 * Check if code word listener is active
 */
export const isVoiceListenerActive = (): boolean => {
  return voiceListenerInstance?.isListening ?? false;
};

/**
 * Get voice listener status
 */
export const getVoiceListenerStatus = () => {
  if (!voiceListenerInstance) {
    return { status: 'not-initialized', message: 'Voice listener not initialized' };
  }

  return {
    status: voiceListenerInstance.isListening ? 'listening' : 'stopped',
    isListening: voiceListenerInstance.isListening,
    isStopped: voiceListenerInstance.isStopped,
    retryCount: voiceListenerInstance.retryCount,
    codeWord: voiceListenerInstance.config.codeWord ? '***' : 'not-set',
  };
};

/**
 * Reset voice listener
 */
export const resetVoiceListener = async () => {
  try {
    console.log('🔄 Resetting voice listener...');
    if (voiceListenerInstance?.listeningTimeout) {
      clearTimeout(voiceListenerInstance.listeningTimeout);
    }
    voiceListenerInstance = null;
    console.log('✅ Voice listener reset');
  } catch (err) {
    console.error('⚠️ Error resetting voice listener:', err);
  }
};

/**
 * Load code word from storage
 */
export const loadCodeWordFromStorage = async (): Promise<string | null> => {
  try {
    const codeWordData = await AsyncStorage.getItem('codeWord');
    if (codeWordData) {
      const parsed = JSON.parse(codeWordData) as CodeWord;
      return parsed.codeWord;
    }
    return null;
  } catch (err) {
    console.error('Error loading code word from storage:', err);
    return null;
  }
};
