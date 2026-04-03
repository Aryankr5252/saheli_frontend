import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Animated,
  Alert,
  BackHandler,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Audio } from 'expo-av';
import { useAuth } from '../context/AuthContext';
import { validateCodeWord } from '../utils/validation';
import { ttsService } from '../services/tts';

export default function CodeWordScreen() {
  const router = useRouter();
  const { saveCodeWord, loading, error, clearError } = useAuth();
  const [codeWord, setCodeWord] = useState('');
  const [validationError, setValidationError] = useState('');
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [hasSpoken, setHasSpoken] = useState(false);
  const pulseAnim = new Animated.Value(1);

  // Trigger AI voice when screen loads
  useEffect(() => {
    triggerVoiceGuidance();
  }, []);

  const triggerVoiceGuidance = async () => {
    try {
      setIsSpeaking(true);
      const voiceText = 'Please type your code word. This will be used to activate safety mode.';
      await ttsService.speak(voiceText, {
        rate: 0.95,
        pitch: 1.1,
        language: 'en',
      });
      setHasSpoken(true);
    } catch (err) {
      console.error('Voice guidance error:', err);
    } finally {
      setIsSpeaking(false);
    }
  };

  const handleSaveCodeWord = async () => {
    clearError();
    
    // Validate code word
    if (!codeWord || !codeWord.trim()) {
      setValidationError('Code word cannot be empty - it\'s required for your safety!');
      return;
    }

    if (codeWord.length < 3) {
      setValidationError('Code word must be at least 3 characters long');
      return;
    }

    setValidationError('');

    try {
      await saveCodeWord(codeWord.trim());
      // Only navigate after successful save
      router.replace('/home');
    } catch (err: any) {
      // Error is already set in context
      const errorMsg = err.message || 'Failed to save code word. Please try again.';
      setValidationError(errorMsg);
      Alert.alert('Failed to Save', errorMsg);
    }
  };

  const handleInputChange = (value: string) => {
    setCodeWord(value);
    if (validationError) {
      setValidationError('');
    }
  };

  const scale = pulseAnim.interpolate({
    inputRange: [1, 1.2],
    outputRange: [1, 1.2],
  });

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      style={styles.container}
    >
      <View style={styles.content}>
        {/* Header */}
        <View style={styles.header}>
          <Text style={styles.title}>Create Your Code Word</Text>
          <Text style={styles.subtitle}>
            Your secret word to activate safety mode
          </Text>
        </View>

        {/* Main Content */}
        <View style={styles.mainContent}>
          {error && (
            <View style={styles.errorContainer}>
              <Text style={styles.errorText}>{error}</Text>
            </View>
          )}

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Enter your secret code word</Text>
            <TextInput
              style={[
                styles.input,
                validationError && styles.inputError,
              ]}
              placeholder="e.g., 'Paris', 'Tiger', 'Purple'"
              placeholderTextColor="#888"
              value={codeWord}
              onChangeText={handleInputChange}
              editable={!loading}
              maxLength={50}
            />
            <View style={styles.characterCount}>
              <Text style={styles.characterCountText}>
                {codeWord.length} / 50 characters
              </Text>
            </View>
            {validationError && (
              <Text style={styles.fieldError}>{validationError}</Text>
            )}
          </View>

          <View style={styles.infoBox}>
            <Text style={styles.infoTitle}>💡 Tip:</Text>
            <Text style={styles.infoText}>
              Choose a word you can remember easily but others won't guess. You'll use this
              to trigger safety alerts.
            </Text>
          </View>

          {/* Save Button */}
          <TouchableOpacity
            style={[styles.button, loading && styles.buttonDisabled]}
            onPress={handleSaveCodeWord}
            disabled={loading}
          >
            {loading ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.buttonText}>Save Code Word</Text>
            )}
          </TouchableOpacity>
        </View>

        {/* Bottom AI Assistant Indicator */}
        <View style={styles.assistantContainer}>
          <Animated.View
            style={[
              styles.assistantDot,
              {
                transform: [{ scale }],
              },
            ]}
          >
            <View
              style={[
                styles.assistantDotInner,
                isSpeaking && styles.assistantDotActive,
              ]}
            />
          </Animated.View>
          <View style={styles.assistantText}>
            <Text style={styles.assistantTitle}>Saheli AI Assistant</Text>
            <Text style={styles.assistantStatus}>
              {isSpeaking
                ? '🎤 Listening & Guiding...'
                : hasSpoken
                  ? '✓ Ready'
                  : 'Ready to assist'}
            </Text>
          </View>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0A1A2F',
  },
  content: {
    flex: 1,
    padding: 20,
    justifyContent: 'space-between',
  },
  header: {
    marginTop: 40,
    marginBottom: 40,
  },
  title: {
    fontSize: 32,
    fontWeight: 'bold',
    color: '#00D9FF',
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 14,
    color: '#888',
    lineHeight: 20,
  },
  mainContent: {
    flex: 1,
    justifyContent: 'flex-start',
    gap: 20,
  },
  errorContainer: {
    backgroundColor: 'rgba(255, 107, 107, 0.1)',
    borderLeftWidth: 4,
    borderLeftColor: '#FF6B6B',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 4,
  },
  errorText: {
    color: '#FF6B6B',
    fontSize: 14,
  },
  inputGroup: {
    gap: 8,
  },
  label: {
    color: '#FFF',
    fontSize: 14,
    fontWeight: '600',
  },
  input: {
    backgroundColor: '#1A2F4F',
    borderWidth: 2,
    borderColor: '#00D9FF',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    color: '#FFF',
    fontSize: 16,
  },
  inputError: {
    borderColor: '#FF6B6B',
  },
  characterCount: {
    alignItems: 'flex-end',
    paddingHorizontal: 4,
  },
  characterCountText: {
    fontSize: 12,
    color: '#888',
  },
  fieldError: {
    color: '#FF6B6B',
    fontSize: 12,
  },
  infoBox: {
    backgroundColor: 'rgba(0, 217, 255, 0.1)',
    borderLeftWidth: 4,
    borderLeftColor: '#00D9FF',
    paddingHorizontal: 12,
    paddingVertical: 12,
    borderRadius: 8,
    marginVertical: 10,
  },
  infoTitle: {
    color: '#00D9FF',
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 4,
  },
  infoText: {
    color: '#CCC',
    fontSize: 13,
    lineHeight: 18,
  },
  button: {
    backgroundColor: '#00D9FF',
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 10,
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  buttonText: {
    color: '#0A1A2F',
    fontSize: 16,
    fontWeight: 'bold',
  },
  voiceButton: {
    backgroundColor: 'rgba(0, 217, 255, 0.2)',
    borderWidth: 2,
    borderColor: '#00D9FF',
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
    marginBottom: 8,
  },
  voiceButtonActive: {
    backgroundColor: 'rgba(255, 107, 107, 0.2)',
    borderColor: '#FF6B6B',
  },
  voiceButtonContent: {
    alignItems: 'center',
    gap: 4,
  },
  voiceButtonText: {
    color: '#00D9FF',
    fontSize: 15,
    fontWeight: '600',
  },
  recordingTimer: {
    color: '#FF6B6B',
    fontSize: 12,
    fontWeight: 'bold',
    marginTop: 4,
  },
  recognizedText: {
    color: '#00D9FF',
    fontSize: 12,
    fontWeight: '500',
    marginTop: 4,
    fontStyle: 'italic',
  },
  assistantContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1A2F4F',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 12,
    borderTopWidth: 1,
    borderTopColor: '#00D9FF',
    marginTop: 20,
    gap: 12,
  },
  assistantDot: {
    width: 50,
    height: 50,
    justifyContent: 'center',
    alignItems: 'center',
  },
  assistantDotInner: {
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: '#888',
  },
  assistantDotActive: {
    backgroundColor: '#00D9FF',
    shadowColor: '#00D9FF',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.8,
    shadowRadius: 10,
    elevation: 10,
  },
  assistantText: {
    flex: 1,
  },
  assistantTitle: {
    color: '#00D9FF',
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 2,
  },
  assistantStatus: {
    color: '#888',
    fontSize: 11,
  },
});
