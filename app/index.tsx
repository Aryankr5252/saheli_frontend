import { useAuth } from '../context/AuthContext';
import { useRouter, useRootNavigationState } from 'expo-router';
import { useEffect } from 'react';
import { View, ActivityIndicator } from 'react-native';

export default function Index() {
  const { firebaseUser, loading } = useAuth();
  const router = useRouter();
  const navigationState = useRootNavigationState();

  useEffect(() => {
    if (!navigationState?.key || loading) return;

    if (!firebaseUser) {
      router.replace('/login');
    } else {
      router.replace('/home');
    }
  }, [firebaseUser, loading, navigationState?.key]);

  return (
    <View
      style={{
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: '#0A1A2F',
      }}
    >
      <ActivityIndicator size="large" color="#00D9FF" />
    </View>
  );
}
