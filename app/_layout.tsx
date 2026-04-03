import { Stack, useRouter, useSegments } from 'expo-router';
import { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { AuthProvider, useAuth } from '../context/AuthContext';

function RootLayoutNav() {
  const { firebaseUser, loading, codeWordSet } = useAuth();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;

    const inAuthGroup = ['login', 'signup'].includes(segments[0] || '');
    const inCodeWordScreen = segments[0] === 'codeword';
    const inProtectedScreen = ['home', 'profile'].includes(segments[0] || '');

    console.log('🔍 Routing Check:', {
      firebaseUser: !!firebaseUser,
      codeWordSet,
      currentScreen: segments[0],
      inAuthGroup,
      inCodeWordScreen,
      inProtectedScreen,
    });

    // Not authenticated - send to login
    if (!firebaseUser) {
      if (!inAuthGroup) {
        console.log('↪️ Redirecting to login');
        router.replace('/login');
      }
    }
    // Authenticated with code word set
    else if (firebaseUser && codeWordSet) {
      // On auth screen - redirect to home
      if (inAuthGroup) {
        console.log('↪️ Redirecting to home (already authenticated)');
        router.replace('/home');
      }
      // On code word screen - also redirect to home
      else if (inCodeWordScreen) {
        console.log('↪️ Redirecting to home (code word already set)');
        router.replace('/home');
      }
      // On protected screen (home/profile) - stay here
      else if (inProtectedScreen) {
        console.log('✅ Route OK - authenticated user on protected screen');
      }
    }
    // Authenticated but code word not set
    else if (firebaseUser && !codeWordSet) {
      // On protected screen - redirect to code word
      if (inProtectedScreen) {
        console.log('↪️ Redirecting to code word screen (not set)');
        router.replace('/codeword');
      }
      // On auth screen - redirect to code word
      else if (inAuthGroup) {
        console.log('↪️ Redirecting to code word screen (from auth)');
        router.replace('/codeword');
      }
      // Already on code word screen - stay here
      else if (inCodeWordScreen) {
        console.log('✅ Route OK - on code word screen');
      }
    }
  }, [firebaseUser, loading, codeWordSet, segments]);

  if (loading) {
    return (
      <View 
        style={{ 
          flex: 1, 
          justifyContent: 'center', 
          alignItems: 'center', 
          backgroundColor: '#0A1A2F' 
        }}
      >
        <ActivityIndicator size="large" color="#00D9FF" />
      </View>
    );
  }

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: '#0A1A2F' },
      }}
    >
      {/* Auth Screens */}
      <Stack.Screen 
        name="login"
        options={{
          gestureEnabled: false,
        }}
      />
      <Stack.Screen 
        name="signup"
        options={{
          gestureEnabled: false,
        }}
      />

      {/* Protected Screens */}
      <Stack.Screen 
        name="codeword"
        options={{
          gestureEnabled: false,
          headerShown: false,
        }}
      />
      <Stack.Screen 
        name="home"
        options={{
          gestureEnabled: true,
        }}
      />
      <Stack.Screen 
        name="profile"
        options={{
          gestureEnabled: true,
          headerShown: false,
        }}
      />
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <AuthProvider>
      <RootLayoutNav />
    </AuthProvider>
  );
}
