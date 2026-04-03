import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Alert,
  ActivityIndicator,
  NativeEventEmitter,
  NativeModules,
  Platform,
  SafeAreaView,
  Animated,
} from 'react-native';
import { Audio } from 'expo-av';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useAuth } from '../context/AuthContext';
import { useRouter } from 'expo-router';
import { uploadAudioToCloudinary, uploadVideoToCloudinary } from '../services/cloudinary';
import { uploadVideoToStorage } from '../services/storage';
import { getCurrentLocation, generateGoogleMapsLink, formatLocationText } from '../services/location';
import { sendEmergencyWhatsApp, sendEmergencySMS, generateSMSMessage } from '../services/sms';
import { initVoiceListener, startVoiceListener, stopVoiceListener, loadCodeWordFromStorage } from '../services/voiceListener';

// Wake Word Detection Module (Android only)
const { WakeWordModule } = NativeModules;

const RECORDING_DURATION = 10; // 10 seconds for SOS recording (auto-records, then auto-sends to WhatsApp)
const MINIMUM_VIDEO_DURATION = 3000; // Minimum 3 seconds of video required to produce valid file

type SOSStatus = 'idle' | 'recording' | 'uploading' | 'sharing' | 'complete' | 'error';

export default function HomeScreen() {
  const { user, logout } = useAuth();
  const router = useRouter();
  const [cameraPermission, requestCameraPermission] = useCameraPermissions();

  // SOS State
  const [sosStatus, setSOSStatus] = useState<SOSStatus>('idle');
  const [recording, setRecording] = useState<Audio.Recording | null>(null);
  const [videoRecording, setVideoRecording] = useState<any>(null);
  const [recordingTime, setRecordingTime] = useState(0);
  const [errorMessage, setErrorMessage] = useState('');
  const [cameraReady, setCameraReady] = useState(false); // Track camera mounting
  const recordingIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const isProcessingRef = useRef(false);
  const recordingStoppedRef = useRef(false);
  const cameraRef = useRef<any>(null);
  const videoRecordingPromiseRef = useRef<any>(null); // Store the recordAsync promise
  const videoStartedRef = useRef(false); // Track if video recording has been started
  const videoStartTimeRef = useRef<number | null>(null); // Track WHEN video actually started (timestamp)
  const videoTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null); // Fallback timeout for video
  const audioRecordingRef = useRef<Audio.Recording | null>(null); // Use ref for audio recording (prevents stale closure)
  
  // Voice Listener State
  const [voiceListenerActive, setVoiceListenerActive] = useState(false);
  const [codeWord, setCodeWord] = useState<string | null>(null);
  const voiceListenerInitRef = useRef(false);
  const sosHandlerRef = useRef<() => Promise<void>>(async () => {
    // Placeholder - will be updated
  });

  // Cloudinary & Firebase setup
  useEffect(() => {
    console.log('☁️ Cloudinary configured for audio/video/photo storage');
    console.log('📹 Camera configured for video recording');
    console.log('🔐 Firebase Storage configured for user data');
    console.log('📋 Emergency alert system ready');
  }, []);

  // Voice Listener Setup (Continuous listening for code word)
  useEffect(() => {
    if (!user) {
      console.log('⏭️ User not authenticated, skipping voice listener setup');
      return;
    }

    // Prevent multiple initializations
    if (voiceListenerInitRef.current) {
      console.log('⚠️ Voice listener already initialized in this session');
      return;
    }

    let isMounted = true;

    const setupVoiceListener = async () => {
      try {
        console.log('🎤 Setting up continuous voice listener...');

        // Load code word from storage
        const savedCodeWord = await loadCodeWordFromStorage();
        
        if (!savedCodeWord) {
          console.log('⚠️ No code word saved - skipping voice listener');
          return;
        }

        if (!isMounted) return;

        setCodeWord(savedCodeWord);
        console.log('✅ Code word loaded:', savedCodeWord ? '***' : 'NOT SET');

        // Initialize voice listener
        await initVoiceListener({
          codeWord: savedCodeWord,
          onCodeWordDetected: async () => {
            console.log('🎯 CODE WORD DETECTED BY VOICE LISTENER! Triggering SOS...');
            if (sosStatus === 'idle' && user?.whatsappNumbers?.primary) {
              await sosHandlerRef.current();
            }
          },
          onListeningStart: () => {
            console.log('🎧 Voice listening started');
            if (isMounted) {
              setVoiceListenerActive(true);
            }
          },
          onListeningEnd: () => {
            console.log('🎧 Voice listening paused');
            if (isMounted) {
              setVoiceListenerActive(false);
            }
          },
          onError: (error: string) => {
            console.error('❌ Voice listener error:', error);
            // Optionally show error to user
          },
        });

        if (!isMounted) return;

        // Start listening
        await startVoiceListener();
        voiceListenerInitRef.current = true;

        console.log('✅ Voice listener initialized and started');
      } catch (err) {
        console.error('❌ Voice listener setup failed:', err);
      }
    };

    setupVoiceListener();

    // Cleanup on unmount
    return () => {
      isMounted = false;
      if (voiceListenerInitRef.current) {
        stopVoiceListener().catch((err) =>
          console.warn('⚠️ Error stopping voice listener:', err)
        );
      }
    };
  }, [user]);

  // Handle video recording start when camera is ready
  useEffect(() => {
    if (sosStatus === 'recording' && cameraReady && !videoStartedRef.current) {
      console.log('📹 Camera ready, starting video recording...');
      console.log('📊 State check:', {
        sosStatus,
        cameraReady,
        videoStartedRef: videoStartedRef.current,
        cameraRefExists: !!cameraRef.current,
      });
      startVideoRecording();
    } else if (sosStatus === 'recording' && !cameraReady) {
      console.log('⏳ Waiting for camera to be ready... (cameraReady=false)');
    }
  }, [sosStatus, cameraReady]);

  // Start video recording (now called after camera is ready)
  const startVideoRecording = async () => {
    if (videoStartedRef.current || !cameraRef.current) {
      console.warn('⚠️ Video recording already started or camera not available', {
        videoStartedRef: videoStartedRef.current,
        cameraRefExists: !!cameraRef.current,
      });
      return;
    }

    try {
      videoStartedRef.current = true;
      videoStartTimeRef.current = Date.now(); // ⏱️ CAPTURE WHEN VIDEO ACTUALLY STARTS
      console.log('📹 Delaying 500ms for camera stabilization...');
      
      // Wait 500ms for camera to fully stabilize before recording
      await new Promise(resolve => setTimeout(resolve, 500));
      
      console.log('📹 Calling recordAsync() with proper camera initialization...');
      console.log('⏱️ Video recording start time marked:', new Date(videoStartTimeRef.current!).toISOString());
      console.log('⚙️ Recording config:', {
        maxDuration: RECORDING_DURATION,
        quality: '720p',
        minDuration: MINIMUM_VIDEO_DURATION,
        autoStop: 'Yes - records for 10 seconds then auto-uploads and sends WhatsApp',
      });
      
      // Store promise for later retrieval
      videoRecordingPromiseRef.current = cameraRef.current.recordAsync({
        maxDuration: RECORDING_DURATION,
        quality: '720p',
      });
      
      // Add promise handlers for debugging
      videoRecordingPromiseRef.current
        .then((result: any) => {
          console.log('🎬 VIDEO PROMISE RESOLVED:', result);
          console.log('   URI:', result?.uri);
          console.log('   Duration:', result?.duration);
          return result;
        })
        .catch((err: any) => {
          console.error('❌ VIDEO PROMISE REJECTED:', err.message);
          console.error('   Error code:', err.code);
          console.error('   Error details:', err);
          throw err;
        });
      
      console.log('✅ Video recording promise stored, encoding frames...');
      console.log('🎬 recordAsync() called successfully - promise stored in ref');
    } catch (videoErr: any) {
      console.error('❌ Video recording error during recordAsync call:', {
        message: videoErr.message,
        code: videoErr.code,
        stack: videoErr.stack,
      });
      videoStartedRef.current = false;
      videoStartTimeRef.current = null;
      videoRecordingPromiseRef.current = null;
      // Continue with audio even if video fails
    }
  };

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
   * START SOS - Begin audio + video recording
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

      // Reset flags BEFORE changing status (important!)
      videoStartedRef.current = false;
      setCameraReady(false);
      setRecordingTime(0);
      setErrorMessage('');
      recordingStoppedRef.current = false;

      // Request microphone permission for audio
      const audioPermission = await Audio.requestPermissionsAsync();
      if (!audioPermission.granted) {
        throw new Error('Microphone permission denied');
      }

      // Request camera permission for video
      if (!cameraPermission?.granted) {
        const cameraResult = await requestCameraPermission();
        if (!cameraResult?.granted) {
          throw new Error('Camera permission denied');
        }
      }

      // Setup audio mode
      await Audio.setAudioModeAsync({
        allowsRecordingIOS: true,
        playsInSilentModeIOS: true,
      });

      // Start audio recording
      console.log('🎙️ Starting audio recording...');
      const newRecording = new Audio.Recording();
      await newRecording.prepareToRecordAsync(
        Audio.RecordingOptionsPresets.HIGH_QUALITY
      );
      await newRecording.startAsync();
      setRecording(newRecording);
      audioRecordingRef.current = newRecording; // Store in ref to avoid stale closure
      console.log('✅ Audio recording started');

      // Now set status to 'recording' - this will trigger camera mount in UI
      // The useEffect will then call startVideoRecording() once camera is ready
      setSOSStatus('recording');

      // Timer for audio recording display + callback at 20 seconds to finalize upload
      recordingIntervalRef.current = setInterval(() => {
        setRecordingTime((prev) => {
          const newTime = prev + 1;
          console.log(`⏱️ Recording time: ${newTime}/${RECORDING_DURATION} seconds`);
          
      if (newTime >= RECORDING_DURATION) {
            // At 10 seconds, trigger finalization (but recordAsync handles its own stop)
            console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
            console.log('⏰ RECORDING TIME REACHED (10secs)');
            console.log('📹 Video recordAsync is auto-stopping (maxDuration reached)');
            console.log('🎙️ Audio recording is auto-stopping');
            console.log('🚀 Auto-upload and auto-send WhatsApp will start now');
            
            // Clear interval IMMEDIATELY to prevent duplicate calls
            if (recordingIntervalRef.current) {
              clearInterval(recordingIntervalRef.current);
              recordingIntervalRef.current = null;
            }
            
            // Trigger finalization WITH 2 SECOND DELAY
            // This ensures video promise gets time to fully resolve (shorter for 10s recording)
            console.log('⏳ Delaying 2 seconds before finalization to allow video promise resolution...');
            setTimeout(() => {
              console.log('🔔 Calling finalizeRecording() after 2s delay...');
              finalizeRecording();
            }, 2000);
          }
          return newTime;
        });
      }, 1000);

      console.log('✅ SOS recording initiated (awaiting camera for video)');
    } catch (error) {
      console.error('❌ SOS start error:', error);
      setSOSStatus('error');
      setErrorMessage(
        error instanceof Error ? error.message : 'Failed to start recording'
      );
      Alert.alert('Error', `Failed to start recording: ${error}`);
    }
  };

  // Update SOS handler ref whenever dependencies change
  useEffect(() => {
    sosHandlerRef.current = handleSOSPress;
  }, [handleSOSPress]);

  /**
   * FINALIZE RECORDING - Called at 20 seconds or when user clicks Stop
   * Stops AUDIO only, waits for VIDEO to complete, then uploads
   */
  const finalizeRecording = async () => {
    try {
      console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
      console.log('🔔 finalizeRecording() CALLED');
      console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
      
      // Check flags BEFORE setting them
      if (isProcessingRef.current) {
        console.log('⚠️ Already processing - RETURNING');
        return;
      }
      if (recordingStoppedRef.current) {
        console.log('⚠️ Already stopped - RETURNING');
        return;
      }

      // NOW set the flags
      isProcessingRef.current = true;
      recordingStoppedRef.current = true;
      console.log('✅ Set processing flags TRUE');
      console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');

      // Clear any conflicting timers IMMEDIATELY
      if (recordingIntervalRef.current) {
        clearInterval(recordingIntervalRef.current);
        recordingIntervalRef.current = null;
        console.log('⏹️ Cleared recording interval timer');
      }

      let audioUri = null;
      let videoUri = null;

      // STEP 1: Stop audio recording (audio can stop now)
      console.log('🎙️ Step 1: Stopping audio recording...');
      try {
        if (audioRecordingRef.current) {
          await audioRecordingRef.current.stopAndUnloadAsync();
          audioUri = audioRecordingRef.current.getURI();
          audioRecordingRef.current = null;
          setRecording(null);
          console.log('✅ Audio recording stopped, URI:', audioUri);
        } else {
          console.warn('⚠️ No audio recording found in ref');
        }
      } catch (audioErr) {
        console.error('❌ Audio stop error:', audioErr);
      }

      // STEP 2: Wait for video to complete (DO NOT call stopRecording!)
      console.log('📹 Step 2: Waiting for video recordAsync to complete...');
      console.log('⚠️ NOT calling stopRecording - letting recordAsync(maxDuration:20s) handle it');
      
      if (videoRecordingPromiseRef.current) {
        try {
          console.log('⏳ Awaiting recordAsync promise WITH 20 SECOND TIMEOUT...');
          console.log('   (video records for 10s, timeout = 20s buffer for encoding)');
          
          // Create a timeout promise (20 seconds - video runs 10s + buffer for encoding)
          const timeoutPromise = new Promise((_, reject) =>
            setTimeout(() => reject(new Error('Video timeout: recordAsync did not complete in 20 seconds')), 20000)
          );
          
          // Race between video promise and timeout
          const videoResult = await Promise.race([
            videoRecordingPromiseRef.current,
            timeoutPromise
          ]);
          
          console.log('✅ recordAsync().then() RESOLVED after', Math.floor((Date.now() - videoStartTimeRef.current!) / 1000), 'seconds');
          console.log('📹 Video result object:', videoResult);
          console.log('📹 Video result keys:', videoResult ? Object.keys(videoResult) : 'null');
          
          if (videoResult?.uri) {
            videoUri = videoResult.uri;
            console.log('✅ Video URI extracted from .uri field:', videoUri);
          } else {
            console.warn('⚠️ Video result exists but NO .uri field');
            console.log('   Available keys:', Object.keys(videoResult || {}));
            // Try alternate field names common with camera APIs
            if (videoResult) {
              videoUri = videoResult.uri || videoResult.url || (videoResult as any).filePath || (videoResult as any).path;
              if (videoUri) {
                console.log('✅ Video URI found at alternate field:', videoUri);
              } else {
                console.error('❌ No valid URI found at any expected field (uri, url, filePath, path)');
              }
            }
          }
        } catch (promiseErr: any) {
          console.error('❌ recordAsync promise error:', promiseErr.message);
          console.warn('⚠️ Video recording likely failed or timed out');
          console.error('📋 Diagnostic info:');
          console.error('   - Camera ref valid:', !!cameraRef.current);
          console.error('   - Recording duration target:', RECORDING_DURATION, 'seconds');
          console.error('   - Actual recording time:', Math.floor((Date.now() - videoStartTimeRef.current!) / 1000), 'seconds');
          console.error('Common causes:');
          console.error('   1️⃣ Camera unmounted during recording');
          console.error('   2️⃣ recordAsync called before camera ready');
          console.error('   3️⃣ Insufficient disk space');
          console.error('   4️⃣ Camera permission revoked');
          console.error('   5️⃣ Timer/interval interference');
          console.error('Full error:', promiseErr);
        }
      } else {
        console.warn('⚠️ No video promise stored - video never started');
      }

      // Reset video refs
      videoRecordingPromiseRef.current = null;
      videoStartedRef.current = false;
      videoStartTimeRef.current = null;

      // STEP 3: Upload and share
      console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
      console.log('📊 Recording Summary:');
      console.log('  🎙️ Audio URI:', audioUri ? 'CAPTURED' : 'FAILED');
      console.log('  📹 Video URI:', videoUri ? 'CAPTURED' : 'FAILED/NULL');
      console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');

      if (!audioUri) {
        console.warn('⚠️ WARNING: No audio URI captured - proceeding with video/location only');
        // For now, we'll create a placeholder or proceed without audio
        // In production, this should be handled better
      }

      console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
      console.log('📊 FINALIZE COMPLETE - Calling handleUploadAndShare');
      console.log('  Audio URI:', audioUri ? '✅ READY' : '❌ MISSING');
      console.log('  Video URI:', videoUri ? '✅ READY' : '⚠️ NULL');
      console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');

      // Proceed to upload and send SMS
      console.log('🚀 About to call handleUploadAndShare()...');
      await handleUploadAndShare(audioUri, videoUri);
      console.log('✅ handleUploadAndShare() completed successfully');
    } catch (error) {
      console.error('❌ Finalize recording error:', error);
      setSOSStatus('error');
      setErrorMessage(
        error instanceof Error ? error.message : 'Failed to finalize recording'
      );
    } finally {
      console.log('🔚 finalizeRecording() finally block - setting isProcessing=false');
      isProcessingRef.current = false;
    }
  };

  /**
   * STOP RECORDING - Manual button click
   * Also stops AUDIO only, waits for VIDEO, then uploads
   */
  const handleStopRecording = async () => {
    console.log('🛑 MANUAL STOP - User pressed "Stop & Send Alert" button');
    // Just call finalizeRecording - same logic for both manual and auto-stop
    await finalizeRecording();
  };

  /**
   * UPLOAD TO CLOUDINARY & GET LOCATION - Then auto-send alert
   */
  const handleUploadAndShare = async (audioUri: string | null, videoUri: string | null) => {
    try {
      setSOSStatus('uploading');
      console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
      console.log('📤 AUTO UPLOAD & SEND PHASE STARTED');
      console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');

      console.log('⏱️ Starting upload process...');
      console.log('📁 Audio URI:', audioUri ? '✅ PRESENT' : '❌ MISSING');
      console.log('📁 Video URI:', videoUri ? '✅ PRESENT' : '❌ MISSING');

      // Get location (non-blocking)
      console.log('📍 Fetching location...');
      let location = null;
      try {
        location = await getCurrentLocation();
      } catch (locError) {
        console.warn('⚠️ Location unavailable:', locError);
      }

      const locationLink = location
        ? generateGoogleMapsLink(location.latitude, location.longitude)
        : 'Location not available - https://maps.google.com/';

      let audioUrl: string | null = null;
      
      // Upload audio to Cloudinary (if available)
      if (audioUri) {
        console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
        console.log('🎙️ AUDIO UPLOAD STARTING');
        console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
        try {
          console.log('🎙️ Uploading audio to Cloudinary...');
          audioUrl = await uploadAudioToCloudinary(
            audioUri,
            `saheli_emergency_${Date.now()}.m4a`
          );
          console.log('✅ Audio URL obtained:', audioUrl);
        } catch (audioUploadErr) {
          console.error('❌ Audio upload FAILED:', audioUploadErr);
          console.warn('⚠️ Continuing without audio');
        }
      } else {
        console.log('⚠️ NO AUDIO URI - Audio recording failed');
        console.log('   Will send alert with location only');
      }

      // Upload video to Cloudinary with Firebase fallback (if available)
      let videoUrl: string | null = null;
      console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
      console.log('📹 VIDEO UPLOAD STARTING');
      console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
      if (videoUri) {
        console.log('✅ Video URI exists');
        console.log('   Video URI:', videoUri.substring(0, 100) + '...');
        
        // STRATEGY 1: Try Cloudinary first (faster CDN)
        console.log('📤 Strategy 1: Attempting Cloudinary upload...');
        try {
          videoUrl = await uploadVideoToCloudinary(
            videoUri,
            `saheli_emergency_${Date.now()}.mp4`
          );
          console.log('✅ Video uploaded to Cloudinary');
          console.log('✅ Video URL obtained:', videoUrl);
        } catch (cloudinaryErr: any) {
          console.warn('⚠️ Cloudinary upload failed:', cloudinaryErr?.message || String(cloudinaryErr));
          console.log('📤 Strategy 2: Falling back to Firebase Storage...');
          
          // STRATEGY 2: Fallback to Firebase Storage if Cloudinary fails
          try {
            videoUrl = await uploadVideoToStorage(
              videoUri,
              `saheli_emergency_${Date.now()}.mp4`
            );
            console.log('✅ Video uploaded to Firebase Storage (fallback)');
            console.log('✅ Video URL obtained:', videoUrl);
          } catch (firebaseErr: any) {
            console.error('❌ Firebase Storage upload also failed:', firebaseErr?.message || String(firebaseErr));
            console.warn('⚠️ Continuing without video');
            videoUrl = null;
          }
        }
      } else {
        console.log('⚠️ NO VIDEO URI - Video recording failed or not available');
        console.log('   Marking as "Not available" in message');
      }

      console.log('✅ All uploads complete');
      console.log('📊 Summary:');
      console.log('📍 Location:', locationLink);
      console.log('🎙️ Audio:', audioUrl ? '✅ UPLOADED' : '❌ NOT CAPTURED');
      console.log('📹 Video:', videoUrl ? '✅ UPLOADED' : '❌ NOT CAPTURED');

      // Send alert immediately after uploads complete
      console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
      console.log('📲 AUTO WHATSAPP SEND PHASE STARTED');
      console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
      await handleShareAlert(audioUrl, videoUrl, locationLink);
    } catch (error) {
      console.error('❌ Upload error:', error);
      setSOSStatus('error');
      const errorMsg = error instanceof Error ? error.message : 'Upload failed';
      setErrorMessage(errorMsg);
      Alert.alert('Upload Error', errorMsg);
    }
  };

  /**
   * SEND EMERGENCY WHATSAPP - With audio and location (video optional)
   */
  const handleShareAlert = async (
    audioUrl: string | null,
    videoUrl: string | null,
    locationLink: string
  ) => {
    try {
      setSOSStatus('sharing');

      console.log('👤 User data:', 
        user ? {
          email: user.email,
          name: user.name,
          phone: user.whatsappNumbers
        } : 'NO USER DATA');

      const primaryContact = user?.whatsappNumbers?.primary;
      if (!primaryContact) {
        setSOSStatus('error');
        setErrorMessage('❌ No emergency contact configured!');
        Alert.alert(
          'No Emergency Contact',
          'Please add your emergency contact number in your profile before using SOS',
          [{ text: 'OK', onPress: () => handleReset() }]
        );
        return;
      }

      console.log('📱 Primary contact:', primaryContact);

      // Format phone number
      const formattedPhone = primaryContact.startsWith('+')
        ? primaryContact
        : `+91${primaryContact}`;

      // Generate message with available URLs  
      const audioNote = audioUrl ? `🎙️ AUDIO EVIDENCE:\n${audioUrl}\n\n` : '';
      const videoNote = videoUrl ? `📹 VIDEO EVIDENCE:\n${videoUrl}\n\n` : '';
      const alertMessage = `🚨 EMERGENCY ALERT 🚨\n\n${user?.name || 'Someone'} needs help!\n\n📍 LOCATION:\n${locationLink}\n\n${audioNote}${videoNote}⚠️ URGENT - Please check immediately!`;

      console.log('📱 Sending emergency WhatsApp alert...');
      console.log('Message:', alertMessage);
      console.log('To:', formattedPhone);
      console.log('\n📋 WHATSAPP CALL DETAILS:');
      console.log('   Phone Number (raw):', primaryContact);
      console.log('   Phone Number (formatted):', formattedPhone);
      console.log('   User Name:', user?.name);
      console.log('   Location Link:', locationLink);
      console.log('   Audio URL:', audioUrl ? '✅ YES' : '❌ NO');
      console.log('   Video URL:', videoUrl ? '✅ YES' : '❌ NO');
      console.log('   Calling sendEmergencyWhatsApp() now...\n');

      // Send via WhatsApp with template
      const whatsappSent = await sendEmergencyWhatsApp(
        formattedPhone,
        user?.name || 'User',
        locationLink,
        audioUrl || 'Audio not available',
        videoUrl || 'Video not available'
      );

      if (whatsappSent) {
        console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
        console.log('✅ EMERGENCY WHATSAPP SENT SUCCESSFULLY!');
        console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
        console.log('📱 Recipient:', formattedPhone);
        console.log('🎙️ Audio Link:', audioUrl ? '✅ INCLUDED' : '❌ NOT AVAILABLE');
        console.log('📹 Video Link:', videoUrl ? '✅ INCLUDED' : '❌ NOT AVAILABLE');
        console.log('📍 Location:', locationLink);
        console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
        
        console.log('✅ Emergency WhatsApp alert sent successfully!');
        setSOSStatus('complete');
        
        const evidenceNote = audioUrl ? '🎙️ Audio evidence link included\n' : '';
        const videoEvidenceNote = videoUrl ? '📹 Video evidence link included\n' : '';
        Alert.alert(
          '✅ Emergency Alert Sent via WhatsApp!',
          `WhatsApp sent to: ${formattedPhone}\n\n📍 Location included\n${evidenceNote}${videoEvidenceNote}\nAuthorities will receive your information.`,
          [{ text: 'OK', onPress: () => handleReset() }]
        );
      } else {
        console.error('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
        console.error('❌ WHATSAPP API FAILED!');
        console.error('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
        console.error('📊 Debugging Info:');
        console.error('   Phone:', formattedPhone);
        console.error('   User Name:', user?.name);
        console.error('   Audio URL:', audioUrl);
        console.error('   Video URL:', videoUrl);
        console.error('   Location:', locationLink);
        console.error('   Check console above for API error details');
        console.error('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
        throw new Error('Failed to send emergency WhatsApp alert - check console logs');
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

      // Stop audio recording if active
      if (recording && !recordingStoppedRef.current) {
        try {
          recordingStoppedRef.current = true;
          await recording.stopAndUnloadAsync();
        } catch (err) {
          console.warn('⚠️ Audio unload error in reset:', err);
        }
        setRecording(null);
      }

      // Stop video recording if active
      if (cameraRef.current && videoRecordingPromiseRef.current) {
        try {
          await cameraRef.current.stopRecording();
          // Also try to await the promise
          try {
            await videoRecordingPromiseRef.current;
          } catch (err) {
            console.warn('⚠️ Video promise error in reset:', err);
          }
        } catch (err) {
          console.warn('⚠️ Video stop error in reset:', err);
        }
      }

      // Reset states
      setSOSStatus('idle');
      setRecordingTime(0);
      setErrorMessage('');
      setVideoRecording(null);
      setCameraReady(false);
      videoRecordingPromiseRef.current = null;
      videoStartedRef.current = false;
      recordingStoppedRef.current = false;
      isProcessingRef.current = false;
    } catch (error) {
      console.error('❌ Reset error:', error);
    }
  };

  const handleLogout = async () => {
    try {
      await handleReset();
      await logout();
      router.replace('/login');
    } catch (error) {
      console.error('Logout error:', error);
    }
  };

  const isEmergencyActive = sosStatus !== 'idle';
  const canPressSOSButton =
    sosStatus === 'idle' || sosStatus === 'complete' || sosStatus === 'error';

  return (
    <SafeAreaView style={styles.safeContainer}>
      <ScrollView style={styles.container} contentContainerStyle={styles.content} scrollIndicatorInsets={{ right: 1 }}>
        {/* HEADER */}
        <View style={styles.header}>
          <View>
            <Text style={styles.greeting}>Hey, {user?.name}! 👋</Text>
            <Text style={styles.subtitle}>Stay safe with Saheli</Text>
          </View>
          <TouchableOpacity
            style={styles.profileButton}
            onPress={() => router.push('/profile')}
            activeOpacity={0.7}
          >
            <Text style={styles.profileButtonText}>⚙️</Text>
          </TouchableOpacity>
        </View>

        {/* CAMERA PREVIEW - ALWAYS mounted to prevent unmounting during recording */}
        {cameraPermission?.granted && (
          <View style={[styles.cameraContainer, !isEmergencyActive && styles.cameraHidden]}>
            <CameraView
              ref={cameraRef}
              style={styles.camera}
              facing="front"
              onCameraReady={() => {
                console.log('🎬 Camera mounted and ready');
                setCameraReady(true);
              }}
            >
              {isEmergencyActive && (
                <View style={styles.cameraOverlay}>
                  <Text style={styles.cameraText}>📹 Streaming Live</Text>
                  <Text style={styles.cameraTimer}>{formatTime(recordingTime)}</Text>
                </View>
              )}
            </CameraView>
          </View>
        )}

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
            activeOpacity={0.7}
          >
          {sosStatus === 'idle' ? (
            <>
              <Text style={styles.sosButtonIcon}>🆘</Text>
              <Text style={styles.sosButtonText}>EMERGENCY SOS</Text>
              <Text style={styles.sosSubText}>Tap to alert</Text>
            </>
          ) : sosStatus === 'recording' ? (
            <>
              <View style={styles.recordingIndicator} />
              <Text style={styles.sosButtonIcon}>🎙️</Text>
              <Text style={styles.sosButtonText}>Recording...</Text>
              <Text style={styles.timerText}>{formatTime(recordingTime)}s</Text>
            </>
          ) : sosStatus === 'uploading' ? (
            <>
              <ActivityIndicator size="large" color="#FFF" />
              <Text style={styles.sosButtonText}>Uploading...</Text>
            </>
          ) : sosStatus === 'sharing' ? (
            <>
              <ActivityIndicator size="large" color="#FFF" />
              <Text style={styles.sosButtonText}>Sending Alert...</Text>
            </>
          ) : sosStatus === 'complete' ? (
            <>
              <Text style={styles.sosButtonIcon}>✓</Text>
              <Text style={styles.sosButtonText}>Alert Sent!</Text>
            </>
          ) : (
            <>
              <Text style={styles.sosButtonIcon}>⚠️</Text>
              <Text style={styles.sosButtonText}>Error - Retry</Text>
            </>
          )}
        </TouchableOpacity>

        {/* Timer for recording duration */}
        {sosStatus === 'recording' && (
          <View style={styles.timerContainer}>
            <View style={styles.timerBar}>
              <View
                style={[
                  styles.timerFill,
                  { width: `${(recordingTime / RECORDING_DURATION) * 100}%` },
                ]}
              />
            </View>
            <View style={styles.timerInfo}>
              <Text style={styles.timerLabel}>{formatTime(recordingTime)}/{formatTime(RECORDING_DURATION)}s</Text>
              <Text style={styles.timerSubLabel}>Auto-stop in {RECORDING_DURATION - recordingTime}s</Text>
            </View>
          </View>
        )}

        {/* Error message */}
        {errorMessage && (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{errorMessage}</Text>
          </View>
        )}
      </View>

      {/* QUICK INFO CARDS */}
      <View style={styles.cardsContainer}>
        {/* Contact Card */}
        <View style={styles.infoCard}>
          <Text style={styles.cardIcon}>📱</Text>
          <Text style={styles.cardTitle}>Emergency Contact</Text>
          <Text style={styles.cardValue}>
            {user?.whatsappNumbers?.primary ? `+${user.whatsappNumbers.primary}` : 'Not set'}
          </Text>
        </View>

        {/* Location Card */}
        <View style={styles.infoCard}>
          <Text style={styles.cardIcon}>📍</Text>
          <Text style={styles.cardTitle}>Location Share</Text>
          <Text style={styles.cardValue}>Active</Text>
        </View>
      </View>

      {/* FEATURES SECTION - SIMPLIFIED */}
      <View style={styles.featureSection}>
        <Text style={styles.featureTitle}>How it works</Text>
        <View style={styles.featureRow}>
          <View style={styles.featureStep}>
            <Text style={styles.stepNumber}>1</Text>
            <Text style={styles.stepText}>Tap SOS</Text>
          </View>
          <Text style={styles.featureArrow}>→</Text>
          <View style={styles.featureStep}>
            <Text style={styles.stepNumber}>2</Text>
            <Text style={styles.stepText}>10 sec</Text>
          </View>
          <Text style={styles.featureArrow}>→</Text>
          <View style={styles.featureStep}>
            <Text style={styles.stepNumber}>3</Text>
            <Text style={styles.stepText}>Send</Text>
          </View>
        </View>
      </View>

      {/* BOTTOM SECTION */}
      <TouchableOpacity style={styles.logoutButton} onPress={handleLogout}>
        <Text style={styles.logoutText}>Logout</Text>
      </TouchableOpacity>
    </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeContainer: {
    flex: 1,
    backgroundColor: '#0D1117',
    paddingTop: 10,
  },
  container: {
    flex: 1,
    backgroundColor: '#0D1117',
  },
  content: {
    padding: 16,
    paddingTop: 8,
    paddingBottom: 30,
  },

  // ===== HEADER =====
  header: {
    marginBottom: 32,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  greeting: {
    fontSize: 34,
    fontWeight: '900',
    color: '#FFFFFF',
    marginBottom: 4,
    letterSpacing: -0.8,
  },
  subtitle: {
    fontSize: 14,
    color: '#14B8A6',
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  profileButton: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: 'rgba(20, 184, 166, 0.12)',
    borderWidth: 2,
    borderColor: '#14B8A6',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#14B8A6',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.25,
    shadowRadius: 12,
    elevation: 6,
  },
  profileButtonText: {
    fontSize: 26,
  },

  // ===== CAMERA =====
  cameraContainer: {
    width: '100%',
    height: 200,
    marginBottom: 28,
    borderRadius: 18,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: 'rgba(220, 38, 38, 0.3)',
    shadowColor: '#DC2626',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.25,
    shadowRadius: 16,
    elevation: 10,
  },
  cameraHidden: {
    display: 'none',
  },
  camera: {
    flex: 1,
  },
  cameraOverlay: {
    flex: 1,
    backgroundColor: 'rgba(220, 38, 38, 0.2)',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 10,
  },
  cameraText: {
    color: '#FFF',
    fontSize: 17,
    fontWeight: '800',
    letterSpacing: -0.4,
  },
  cameraTimer: {
    color: '#FCA5A5',
    fontSize: 32,
    fontWeight: '900',
  },

  // ===== SOS SECTION =====
  sosSection: {
    marginBottom: 40,
    alignItems: 'center',
    gap: 18,
  },
  sosButton: {
    width: 200,
    height: 200,
    borderRadius: 100,
    backgroundColor: '#DC2626',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#DC2626',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.6,
    shadowRadius: 28,
    elevation: 24,
    gap: 8,
  },
  sosButtonActive: {
    backgroundColor: '#B91C1C',
    shadowOpacity: 0.85,
    shadowRadius: 36,
  },
  sosButtonUploading: {
    backgroundColor: '#14B8A6',
    shadowColor: '#14B8A6',
  },
  sosButtonSharing: {
    backgroundColor: '#F59E0B',
    shadowColor: '#F59E0B',
  },
  sosButtonError: {
    backgroundColor: '#DC2626',
    opacity: 0.75,
  },
  sosButtonIcon: {
    fontSize: 64,
  },
  sosButtonText: {
    fontSize: 18,
    fontWeight: '900',
    color: '#FFF',
    textAlign: 'center',
    letterSpacing: -0.5,
  },
  sosSubText: {
    fontSize: 13,
    color: 'rgba(255,255,255,0.75)',
    textAlign: 'center',
    fontWeight: '600',
  },
  recordingIndicator: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#FFF',
    marginBottom: 4,
  },
  timerText: {
    fontSize: 32,
    fontWeight: '900',
    color: '#FFF',
    marginTop: 4,
  },

  // ===== TIMER =====
  timerContainer: {
    width: '100%',
    gap: 14,
  },
  timerBar: {
    height: 10,
    backgroundColor: 'rgba(20, 184, 166, 0.2)',
    borderRadius: 5,
    overflow: 'hidden',
    borderWidth: 1.5,
    borderColor: 'rgba(20, 184, 166, 0.4)',
  },
  timerFill: {
    height: '100%',
    backgroundColor: '#14B8A6',
    borderRadius: 5,
  },
  timerLabel: {
    color: '#14B8A6',
    fontSize: 14,
    fontWeight: '800',
    textAlign: 'center',
  },
  timerInfo: {
    gap: 6,
  },
  timerSubLabel: {
    color: 'rgba(255, 255, 255, 0.6)',
    fontSize: 13,
    textAlign: 'center',
    fontWeight: '600',
  },

  // ===== ERROR BOX =====
  errorBox: {
    backgroundColor: 'rgba(220, 38, 38, 0.15)',
    borderLeftWidth: 4,
    borderLeftColor: '#DC2626',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderRadius: 10,
    width: '100%',
  },
  errorText: {
    color: '#FCA5A5',
    fontSize: 14,
    fontWeight: '600',
  },

  // ===== CARDS CONTAINER =====
  cardsContainer: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 32,
  },
  infoCard: {
    flex: 1,
    backgroundColor: 'rgba(20, 184, 166, 0.1)',
    borderWidth: 1.5,
    borderColor: 'rgba(20, 184, 166, 0.25)',
    borderRadius: 16,
    paddingVertical: 18,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    shadowColor: '#14B8A6',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 10,
    elevation: 5,
  },
  cardIcon: {
    fontSize: 32,
  },
  cardTitle: {
    fontSize: 12,
    color: 'rgba(255, 255, 255, 0.65)',
    fontWeight: '700',
    textAlign: 'center',
  },
  cardValue: {
    fontSize: 13,
    color: '#14B8A6',
    fontWeight: '800',
    textAlign: 'center',
  },

  // ===== FEATURES SECTION =====
  featureSection: {
    marginBottom: 30,
    gap: 16,
  },
  featureTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#FFFFFF',
    textAlign: 'center',
    letterSpacing: 0.3,
  },
  featureRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingHorizontal: 6,
  },
  featureStep: {
    flex: 1,
    backgroundColor: 'rgba(245, 158, 11, 0.12)',
    borderWidth: 1.5,
    borderColor: 'rgba(245, 158, 11, 0.3)',
    borderRadius: 14,
    paddingVertical: 16,
    paddingHorizontal: 10,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  stepNumber: {
    fontSize: 20,
    fontWeight: '900',
    color: '#F59E0B',
  },
  stepText: {
    fontSize: 12,
    color: 'rgba(255, 255, 255, 0.75)',
    fontWeight: '700',
  },
  featureArrow: {
    color: '#F59E0B',
    fontSize: 20,
    fontWeight: '900',
    textAlign: 'center',
  },

  // ===== LOGOUT BUTTON =====
  logoutButton: {
    backgroundColor: 'rgba(220, 38, 38, 0.85)',
    paddingVertical: 16,
    borderRadius: 14,
    alignItems: 'center',
    marginTop: 12,
    shadowColor: '#DC2626',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 14,
    elevation: 8,
  },
  logoutText: {
    color: '#FFF',
    fontSize: 17,
    fontWeight: '800',
    letterSpacing: -0.4,
  },
});
