import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { Audio } from 'expo-av';
import { useAuth } from '../context/AuthContext';
import { useRouter } from 'expo-router';
import { uploadAudioToCloudinary } from '../services/cloudinary';
import { getCurrentLocation, generateGoogleMapsLink, formatLocationText } from '../services/location';
import { sendEmergencySMS, generateSMSMessage } from '../services/sms';

const RECORDING_DURATION = 10; // 10 seconds for testing (change to 300 for production 5 min)

type SOSStatus = 'idle' | 'recording' | 'uploading' | 'sharing' | 'complete' | 'error';

export default function HomeScreen() {
  const { user, logout } = useAuth();
  const router = useRouter();

  // SOS State
  const [sosStatus, setSOSStatus] = useState<SOSStatus>('idle');
  const [recording, setRecording] = useState<Audio.Recording | null>(null);
  const [recordingTime, setRecordingTime] = useState(0);
  const [errorMessage, setErrorMessage] = useState('');
  const recordingIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const isProcessingRef = useRef(false); // Flag to prevent double processing
  const recordingStoppedRef = useRef(false); // Flag to prevent double unload of recording

  // Cloudinary & Firebase setup
  useEffect(() => {
    console.log('☁️ Cloudinary configured for audio/video/photo storage');
    console.log('🔐 Firebase Storage configured for user data');
    console.log('📋 Emergency alert system ready');
  }, []);

  // Cleanup recording interval
  useEffect(() => {
    return () => {
      if (recordingIntervalRef.current) {
        clearInterval(recordingIntervalRef.current);
      }
    };
  }, []);

  /**
   * Format timer display (mm:ss)
   */
  const formatTime = (seconds: number): string => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  /**
   * START SOS - Begin audio recording
   */
  const handleSOSPress = async () => {
    try {
      // Verify emergency contact is configured before starting SOS
      const primaryContact = user?.whatsappNumbers?.primary;
      if (!primaryContact) {
        setErrorMessage('❌ No emergency contact configured. Add in profile first!');
        Alert.alert(
          'No Emergency Contact',
          'Please add your emergency contact number in your profile settings before using SOS',
          [{ text: 'OK' }]
        );
        return;
      }

      setSOSStatus('recording');
      setRecordingTime(0);
      setErrorMessage('');
      recordingStoppedRef.current = false; // Reset flag when starting new recording

      // Request audio permission
      const permission = await Audio.requestPermissionsAsync();
      if (!permission.granted) {
        throw new Error('Microphone permission denied');
      }

      // Setup audio mode
      await Audio.setAudioModeAsync({
        allowsRecordingIOS: true,
        playsInSilentModeIOS: true,
      });

      // Start recording
      const newRecording = new Audio.Recording();
      await newRecording.prepareToRecordAsync(
        Audio.RecordingOptionsPresets.HIGH_QUALITY
      );
      await newRecording.startAsync();
      setRecording(newRecording);

      console.log('🎙️ Recording started...');

      // Timer
      recordingIntervalRef.current = setInterval(() => {
        setRecordingTime((prev) => {
          const newTime = prev + 1;
          if (newTime >= RECORDING_DURATION) {
            // Auto-stop after 5 minutes
            handleStopRecording();
            return RECORDING_DURATION;
          }
          return newTime;
        });
      }, 1000);
    } catch (error) {
      console.error('❌ SOS start error:', error);
      setSOSStatus('error');
      setErrorMessage(
        error instanceof Error ? error.message : 'Failed to start recording'
      );
      Alert.alert('Error', `Failed to start recording: ${error}`);
    }
  };

  /**
   * STOP RECORDING - Stop audio recording and proceed with upload
   */
  const handleStopRecording = async () => {
    try {
      if (!recording || isProcessingRef.current || recordingStoppedRef.current) {
        console.log('⚠️ Recording already being processed, already stopped, or no active recording');
        return;
      }

      isProcessingRef.current = true; // Prevent double processing
      recordingStoppedRef.current = true; // Mark recording as stopped to prevent double unload
      console.log('🛑 Stopping recording...');

      // Stop timer
      if (recordingIntervalRef.current) {
        clearInterval(recordingIntervalRef.current);
      }

      // Stop recording
      await recording.stopAndUnloadAsync();
      const uri = recording.getURI();
      setRecording(null); // Clear reference immediately

      if (!uri) throw new Error('Failed to get recording URI');

      console.log('✅ Recording stopped, URI:', uri);
      console.log('⏱️ Recording duration:', formatTime(recordingTime));

      // Proceed to upload
      await handleUploadAndShare(uri);
    } catch (error) {
      console.error('❌ Stop recording error:', error);
      setSOSStatus('error');
      setErrorMessage(
        error instanceof Error ? error.message : 'Failed to stop recording'
      );
      setRecording(null); // Clear reference on error
    } finally {
      isProcessingRef.current = false;
    }
  };

  /**
   * UPLOAD TO CLOUDINARY & GET LOCATION - Then auto-send alert
   */
  const handleUploadAndShare = async (recordingUri: string) => {
    try {
      setSOSStatus('uploading');

      // Get location (non-blocking - continue even if fails)
      console.log('📍 Fetching location...');
      let location = null;
      try {
        location = await getCurrentLocation();
      } catch (locError) {
        console.warn('⚠️ Location unavailable, using default:', locError);
      }

      // Upload audio to Cloudinary (media storage)
      console.log('☁️ Uploading emergency audio to Cloudinary...');
      const audioUrl = await uploadAudioToCloudinary(
        recordingUri,
        `saheli_emergency_${Date.now()}.m4a`
      );

      // Prepare location link
      const locationLink = location
        ? generateGoogleMapsLink(location.latitude, location.longitude)
        : 'Location not available - https://maps.google.com/';

      console.log('✅ Upload complete');
      console.log('🔗 Map link:', locationLink);
      console.log('🎙️ Audio URL:', audioUrl);

      // Auto-send alert after 1 second (shows "Sending Alert..." briefly)
      console.log('⏱️ Auto-sending alert in 1 second...');
      setTimeout(async () => {
        await handleShareAlert(audioUrl, locationLink);
      }, 1000);
    } catch (error) {
      console.error('❌ Upload error:', error);
      setSOSStatus('error');
      const errorMsg =
        error instanceof Error ? error.message : 'Upload failed';
      setErrorMessage(errorMsg);
      Alert.alert('Upload Error', errorMsg);
    }
  };

  /**
   * SEND EMERGENCY SMS - Direct SMS to emergency contact
   */
  const handleShareAlert = async (audioUrl: string, locationLink: string) => {
    try {
      setSOSStatus('sharing');

      // Debug: Log user data
      console.log('👤 User data:', 
        user ? {
          email: user.email,
          name: user.name,
          phone: user.whatsappNumbers
        } : 'NO USER DATA');

      // Get primary emergency contact from user profile
      const primaryContact = user?.whatsappNumbers?.primary;

      if (!primaryContact) {
        setSOSStatus('error');
        setErrorMessage('❌ No emergency contact configured. Add in profile first!');
        Alert.alert(
          'No Emergency Contact',
          'Please add your emergency contact number in your profile before using SOS',
          [{ text: 'OK', onPress: () => handleReset() }]
        );
        return;
      }

      console.log('📱 Primary contact from profile:', primaryContact);
      
      // Ensure phone number has country code
      const formattedPhone = primaryContact.startsWith('+')
        ? primaryContact
        : `+91${primaryContact}`;

      // Generate SMS message with location + audio URL
      const smsMessage = generateSMSMessage(locationLink, audioUrl);

      // Send SMS directly (no WhatsApp attempts)
      console.log('📲 Sending emergency SMS...');
      console.log('📍 Location:', locationLink);
      console.log('🎙️ Audio URL:', audioUrl);
      console.log('📞 To:', formattedPhone);
      
      const smsSent = await sendEmergencySMS(formattedPhone, smsMessage);
      
      if (smsSent) {
        console.log('✅ Emergency SMS sent successfully!');
        setSOSStatus('complete');
        Alert.alert(
          '✅ Emergency Alert Sent!',
          `SMS sent to: ${formattedPhone}\n\n📍 Location included\n🎙️ Audio evidence link included\n\nAuthorities will receive your location and recorded audio.`,
          [{ text: 'OK', onPress: () => handleReset() }]
        );
      } else {
        // SMS Failed
        throw new Error('Failed to send emergency SMS');
      }
    } catch (error) {
      console.error('❌ Share error:', error);
      setSOSStatus('error');
      setErrorMessage(
        error instanceof Error ? error.message : 'Failed to share alert'
      );
      Alert.alert('Error', 'Failed to send alert. Please try again manually.');
    }
  };

  /**
   * RESET - Return to idle state
   */
  const handleReset = async () => {
    try {
      // Stop timer
      if (recordingIntervalRef.current) {
        clearInterval(recordingIntervalRef.current);
      }

      // Stop recording if active AND not already stopped (prevent double unload)
      if (recording && !recordingStoppedRef.current) {
        try {
          recordingStoppedRef.current = true; // Mark as stopped before attempting unload
          await recording.stopAndUnloadAsync();
        } catch (err) {
          console.warn('⚠️ Recording unload error in reset:', err);
        }
        setRecording(null);
      }

      // Reset states
      setSOSStatus('idle');
      setRecordingTime(0);
      setErrorMessage('');
      isProcessingRef.current = false; // Reset processing flag
    } catch (error) {
      console.error('❌ Reset error:', error);
    }
  };

  const handleLogout = async () => {
    try {
      await handleReset();
      await logout();
      router.push('/login');
    } catch (error) {
      console.error('Logout error:', error);
    }
  };

  const isEmergencyActive = sosStatus !== 'idle';
  const canPressSOSButton = sosStatus === 'idle' || sosStatus === 'complete' || sosStatus === 'error';

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <View>
          <Text style={styles.greeting}>Welcome, {user?.name}!</Text>
          <Text style={styles.subtext}>Emergency alert system active</Text>
        </View>
        <TouchableOpacity
          style={styles.profileButton}
          onPress={() => router.push('/profile')}
        >
          <Text style={styles.profileButtonText}>⚙️</Text>
        </TouchableOpacity>
      </View>

      {/* SOS BUTTON SECTION */}
      <View style={styles.sosSection}>
        <TouchableOpacity
          style={[
            styles.sosButton,
            isEmergencyActive && styles.sosButtonActive,
            sosStatus === 'uploading' && styles.sosButtonUploading,
            sosStatus === 'sharing' && styles.sosButtonSharing,
            sosStatus === 'error' && styles.sosButtonError,
          ]}
          onPress={handleSOSPress}
          disabled={!canPressSOSButton}
          activeOpacity={0.8}
        >
          {sosStatus === 'idle' ? (
            <>
              <Text style={styles.sosButtonIcon}>🚨</Text>
              <Text style={styles.sosButtonText}>TAP FOR SOS</Text>
            </>
          ) : sosStatus === 'recording' ? (
            <>
              <View style={styles.recordingIndicator} />
              <Text style={styles.sosButtonIcon}>🎙️</Text>
              <Text style={styles.sosButtonText}>Recording...</Text>
              <Text style={styles.timerText}>{formatTime(recordingTime)}</Text>
            </>
          ) : sosStatus === 'uploading' ? (
            <>
              <ActivityIndicator size="large" color="#00D9FF" />
              <Text style={styles.sosButtonText}>Uploading...</Text>
            </>
          ) : sosStatus === 'sharing' ? (
            <>
              <ActivityIndicator size="large" color="#00D9FF" />
              <Text style={styles.sosButtonText}>Auto-Sending Alert...</Text>
              <Text style={styles.subStatusText}>Contacting emergency contact</Text>
            </>
          ) : sosStatus === 'complete' ? (
            <>
              <Text style={styles.sosButtonIcon}>✅</Text>
              <Text style={styles.sosButtonText}>Alert Sent!</Text>
              <Text style={styles.subStatusText}>Tap again for another SOS</Text>
            </>
          ) : (
            <>
              <Text style={styles.sosButtonIcon}>❌</Text>
              <Text style={styles.sosButtonText}>Error</Text>
              <Text style={styles.subStatusText}>Tap to retry</Text>
            </>
          )}
        </TouchableOpacity>

        {/* Timer for recording duration */}
        {sosStatus === 'recording' && (
          <View style={styles.timerContainer}>
            <Text style={styles.timerLabel}>
              Recording: {formatTime(recordingTime)} / {formatTime(RECORDING_DURATION)}
            </Text>
            <View style={styles.timerBar}>
              <View
                style={[
                  styles.timerFill,
                  { width: `${(recordingTime / RECORDING_DURATION) * 100}%` },
                ]}
              />
            </View>
            <TouchableOpacity
              style={styles.stopButton}
              onPress={handleStopRecording}
            >
              <Text style={styles.stopButtonText}>🛑 Stop Recording</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Error message */}
        {errorMessage && (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{errorMessage}</Text>
          </View>
        )}
      </View>

      {/* STATUS CARD */}
      <View style={styles.statusCard}>
        <View style={styles.statusBadge}>
          <Text style={styles.statusDot}>●</Text>
          <Text style={styles.statusText}>Account Active</Text>
        </View>
        <View style={styles.statusDetails}>
          <Text style={styles.detailLabel}>Email:</Text>
          <Text style={styles.detailValue}>{user?.email}</Text>

          {user?.whatsappNumbers?.primary && (
            <>
              <Text style={styles.detailLabel}>Emergency Contacts:</Text>
              <Text style={styles.detailValue}>
                {[
                  user?.whatsappNumbers?.primary,
                  user?.whatsappNumbers?.secondary,
                  user?.whatsappNumbers?.tertiary,
                ]
                  .filter(Boolean)
                  .join(', ')}
              </Text>
            </>
          )}
        </View>
      </View>

      {/* FEATURES INFO */}
      <View style={styles.infoBox}>
        <Text style={styles.infoTitle}>🚨 SOS Alert System (Auto-Send):</Text>
        <View style={styles.featureList}>
          <Text style={styles.feature}>1️⃣ Tap SOS button to start recording</Text>
          <Text style={styles.feature}>2️⃣ Speak (or stay silent) - records 5 minutes</Text>
          <Text style={styles.feature}>3️⃣ Auto-uploads to cloud</Text>
          <Text style={styles.feature}>4️⃣ ⚡ Auto-sends WhatsApp to your primary contact</Text>
          <Text style={styles.feature}>5️⃣ Message includes location + audio evidence</Text>
          <Text style={styles.featureHighlight}>✓ NO manual clicking needed!</Text>
        </View>
        <View style={styles.testingNotice}>
          <Text style={styles.testingLabel}>🎭 Testing Mode Active</Text>
          <Text style={styles.testingText}>
            Using mock Cloudinary URLs. Setup real API for production:
          </Text>
          <Text style={styles.testingLink}>
            1. https://cloudinary.com (free account)
          </Text>
          <Text style={styles.testingLink}>
            2. Update services/cloudinary.ts with credentials
          </Text>
          <Text style={styles.testingLink}>
            3. Disable mock mode in HomeScreen.tsx
          </Text>
        </View>
      </View>

      <TouchableOpacity style={styles.logoutButton} onPress={handleLogout}>
        <Text style={styles.logoutText}>Logout</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0A1A2F',
  },
  content: {
    padding: 20,
    paddingTop: 40,
    paddingBottom: 40,
  },
  header: {
    marginBottom: 30,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  greeting: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#00D9FF',
    marginBottom: 8,
  },
  subtext: {
    fontSize: 14,
    color: '#888',
  },
  profileButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#1A2F4F',
    borderWidth: 1,
    borderColor: '#00D9FF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  profileButtonText: {
    fontSize: 20,
  },

  // ===== SOS SECTION =====
  sosSection: {
    marginBottom: 40,
    alignItems: 'center',
    gap: 20,
  },
  sosButton: {
    width: 200,
    height: 200,
    borderRadius: 100,
    backgroundColor: '#FF6B6B',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#FF6B6B',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.4,
    shadowRadius: 20,
    elevation: 20,
    gap: 8,
  },
  sosButtonActive: {
    backgroundColor: '#FF4444',
    shadowOpacity: 0.8,
    shadowRadius: 30,
  },
  sosButtonUploading: {
    backgroundColor: '#00D9FF',
    shadowColor: '#00D9FF',
  },
  sosButtonSharing: {
    backgroundColor: '#FFB626',
    shadowColor: '#FFB626',
  },
  sosButtonError: {
    backgroundColor: '#FF6B6B',
    opacity: 0.6,
  },
  sosButtonIcon: {
    fontSize: 60,
  },
  sosButtonText: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#FFF',
    textAlign: 'center',
  },
  subStatusText: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.7)',
    textAlign: 'center',
  },
  recordingIndicator: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#FFF',
    marginBottom: 8,
    opacity: 1,
  },
  timerText: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#FFF',
    marginTop: 8,
  },

  // Timer section
  timerContainer: {
    width: '100%',
    paddingHorizontal: 20,
    gap: 12,
  },
  timerLabel: {
    color: '#00D9FF',
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'center',
  },
  timerBar: {
    height: 6,
    backgroundColor: '#1A3A4F',
    borderRadius: 3,
    overflow: 'hidden',
  },
  timerFill: {
    height: '100%',
    backgroundColor: '#00D9FF',
  },
  stopButton: {
    backgroundColor: '#FF6B6B',
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 8,
    alignItems: 'center',
  },
  stopButtonText: {
    color: '#FFF',
    fontSize: 14,
    fontWeight: 'bold',
  },

  // Error box
  errorBox: {
    backgroundColor: 'rgba(255, 107, 107, 0.1)',
    borderLeftWidth: 4,
    borderLeftColor: '#FF6B6B',
    padding: 12,
    borderRadius: 8,
    width: '100%',
  },
  errorText: {
    color: '#FF6B6B',
    fontSize: 13,
  },

  // ===== STATUS CARD =====
  statusCard: {
    backgroundColor: '#1A2F4F',
    borderWidth: 1,
    borderColor: '#00D9FF',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 16,
    marginBottom: 30,
    gap: 12,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  statusDot: {
    color: '#00D9FF',
    fontSize: 20,
  },
  statusText: {
    color: '#00D9FF',
    fontSize: 14,
    fontWeight: '600',
  },
  statusDetails: {
    gap: 8,
    borderTopWidth: 1,
    borderTopColor: '#2A3F5F',
    paddingHorizontal: 12,
    paddingTop: 12,
  },
  detailLabel: {
    color: '#888',
    fontSize: 12,
    fontWeight: '600',
    marginTop: 8,
  },
  detailValue: {
    color: '#FFF',
    fontSize: 13,
    marginTop: 2,
  },

  // ===== INFO BOX =====
  infoBox: {
    backgroundColor: 'rgba(0, 217, 255, 0.1)',
    borderLeftWidth: 4,
    borderLeftColor: '#00D9FF',
    paddingHorizontal: 16,
    paddingVertical: 16,
    borderRadius: 8,
    marginBottom: 30,
    gap: 12,
  },
  infoTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#00D9FF',
  },
  featureList: {
    gap: 8,
  },
  feature: {
    color: '#CCC',
    fontSize: 12,
    lineHeight: 18,
  },
  featureHighlight: {
    color: '#00D9FF',
    fontSize: 12,
    fontWeight: 'bold',
    lineHeight: 18,
    borderTopWidth: 1,
    borderTopColor: '#00D9FF',
    paddingTop: 8,
    marginTop: 4,
  },
  testingNotice: {
    backgroundColor: 'rgba(255, 182, 38, 0.15)',
    borderLeftWidth: 3,
    borderLeftColor: '#FFB626',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 6,
    marginTop: 8,
    gap: 6,
  },
  testingLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FFB626',
  },
  testingText: {
    fontSize: 11,
    color: '#DDD',
    lineHeight: 16,
  },
  testingLink: {
    fontSize: 10,
    color: '#00D9FF',
    fontFamily: 'monospace',
    lineHeight: 14,
  },

  // ===== LOGOUT =====
  logoutButton: {
    backgroundColor: '#FF6B6B',
    paddingVertical: 14,
    borderRadius: 8,
    alignItems: 'center',
  },
  logoutText: {
    color: '#FFF',
    fontSize: 16,
    fontWeight: 'bold',
  },
});
