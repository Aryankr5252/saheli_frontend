import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  ReactNode,
} from 'react';
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  User as FirebaseUser,
} from 'firebase/auth';
import { doc, setDoc, getDoc } from 'firebase/firestore';
import { auth, firestore } from '../services/firebase';
import { User, SignupFormData, CodeWord } from '../types';
import AsyncStorage from '@react-native-async-storage/async-storage';

interface AuthContextType {
  user: User | null;
  firebaseUser: FirebaseUser | null;
  loading: boolean;
  error: string | null;
  codeWordSet: boolean;
  signup: (formData: SignupFormData) => Promise<void>;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  saveCodeWord: (codeWord: string) => Promise<void>;
  updateCodeWord: (codeWord: string) => Promise<void>;
  getCodeWord: () => Promise<CodeWord | null>;
  updateUserData: (userData: Partial<User>) => Promise<void>;
  clearError: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: ReactNode }> = ({
  children,
}) => {
  const [user, setUser] = useState<User | null>(null);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [codeWordSet, setCodeWordSet] = useState(false);

  // Listen to auth state changes - automatically load user data from Firestore
  useEffect(() => {
    if (!auth) {
      console.warn('⚠️ Firebase Auth not available');
      setLoading(false);
      return;
    }

    console.log('🔄 Setting up auth state listener...');

    // Subscribe to auth state changes
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      try {
        setFirebaseUser(fbUser);

        if (fbUser) {
          console.log('✅ User authenticated:', fbUser.uid);
          
          // Try to load cached data first
          if (firestore) {
            console.log('🔍 Checking for cached user data...');
            const cachedData = await AsyncStorage.getItem('userData');
            if (cachedData) {
              try {
                const userData = JSON.parse(cachedData);
                setUser(userData);
                console.log('✅ Loaded cached user data (will refresh from Firestore if available)');
              } catch (cacheErr) {
                console.warn('⚠️ Cache parse error:', cacheErr);
              }
            }

            // Try to refresh from Firestore (very short timeout)
            try {
              console.log('📥 Attempting to fetch fresh user data from Firestore...');
              const userDocRef = doc(firestore, 'users', fbUser.uid);
              const userDocSnapshot = await Promise.race([
                getDoc(userDocRef),
                new Promise((_, reject) =>
                  setTimeout(() => reject(new Error('Firestore timeout')), 1000)  // 1 second timeout
                ),
              ]) as any;
              
              if (userDocSnapshot.exists()) {
                // Document exists - load data
                const userData = userDocSnapshot.data() as User;
                setUser(userData);
                
                // Update cache
                await AsyncStorage.setItem('userData', JSON.stringify(userData));
                console.log('✅ Fresh user data loaded from Firestore:', userData.name);
              } else if (!cachedData) {
                // Document doesn't exist and no cache
                console.warn('⚠️ No Firestore document and no cache found');
                setUser(null);
              } else {
                // Document doesn't exist but cache exists - use cache
                console.log('✅ Using cached data (Firestore document not found)');
              }
            } catch (firestoreErr: any) {
              // Firestore error - already have cached data or will use it
              console.warn('⚠️ Firestore fetch failed:', firestoreErr.message);
              console.log('✅ Using cached data (Firestore unavailable)');
            }

            // Check if code word exists (very short timeout)
            try {
              console.log('🔑 Checking code word status...');
              const codeWordRef = doc(firestore, 'settings', `${fbUser.uid}_codeword`);
              const codeWordSnapshot = await Promise.race([
                getDoc(codeWordRef),
                new Promise((_, reject) =>
                  setTimeout(() => reject(new Error('Code word check timeout')), 1000)  // 1 second
                ),
              ]) as any;
              
              if (codeWordSnapshot.exists()) {
                console.log('✅ Code word already set');
                setCodeWordSet(true);
              } else {
                console.log('⚠️ Code word not set - user needs to set it');
                setCodeWordSet(false);
              }
            } catch (codeWordErr: any) {
              console.warn('⚠️ Code word check failed:', codeWordErr.message);
              // Don't block on code word check - user can proceed
              setCodeWordSet(false);
            }
          }
        } else {
          // User logged out
          console.log('🚪 User logged out');
          setUser(null);
          setCodeWordSet(false);
          await AsyncStorage.removeItem('userData');
          await AsyncStorage.removeItem('codeWord');
        }
      } catch (err) {
        console.error('❌ Auth state change error:', err);
        setError(String(err));
      } finally {
        setLoading(false);
      }
    });

    return () => {
      console.log('🔌 Cleaning up auth listener');
      unsubscribe();
    };
  }, []);

  const signup = async (formData: SignupFormData) => {
    try {
      setError(null);
      setLoading(true);

      if (!auth || !firestore) {
        throw new Error('Firebase not initialized');
      }

      console.log('📝 Starting signup process...');

      // STEP 1: Create Firebase Auth user (generates UID)
      const { user: fbUser } = await createUserWithEmailAndPassword(
        auth,
        formData.email,
        formData.password
      );
      console.log('✅ Firebase Auth user created:', fbUser.uid);

      // STEP 2: Create complete user document in Firestore using UID as document ID
      // All user data in ONE document: users/{uid}
      // ✅ IMPORTANT: Firestore doesn't accept undefined values - only include defined fields
      const whatsappNumbers: any = {
        primary: formData.whatsappNumber1,
      };
      if (formData.whatsappNumber2?.trim()) {
        whatsappNumbers.secondary = formData.whatsappNumber2;
      }
      if (formData.whatsappNumber3?.trim()) {
        whatsappNumbers.tertiary = formData.whatsappNumber3;
      }

      const userData: User = {
        id: fbUser.uid, // ✅ Use Firebase UID
        name: formData.name,
        email: formData.email,
        whatsappNumbers, // ✅ Clean object with no undefined values
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };

      console.log('📤 Attempting to save user data to Firestore...');

      // STEP 3: Save to Firestore with very short timeout
      try {
        await Promise.race([
          setDoc(doc(firestore, 'users', fbUser.uid), userData, { merge: true }),
          new Promise((_, reject) =>
            setTimeout(() => reject(new Error('Firestore save timeout')), 1000)  // 1 second
          ),
        ]);
        console.log('✅ User document saved to Firestore:', fbUser.uid);
      } catch (firestoreErr: any) {
        console.warn('⚠️ Firestore save failed:', firestoreErr.message);
        console.log('✅ Continuing anyway - data will sync when online');
      }

      // STEP 4: Cache locally for offline access (always do this)
      await AsyncStorage.setItem('userData', JSON.stringify(userData));
      setUser(userData);

      console.log('✅ Signup completed successfully');
    } catch (err: any) {
      const errorMessage = err.message || 'Signup failed';
      console.error('❌ Signup error:', errorMessage);
      setError(errorMessage);
      throw err;
    } finally {
      setLoading(false);
    }
  };

  const login = async (email: string, password: string) => {
    try {
      setError(null);
      setLoading(true);

      if (!auth || !firestore) {
        throw new Error('Firebase not initialized');
      }

      console.log('🔐 Starting login process...');

      // STEP 1: Authenticate user
      const { user: fbUser } = await signInWithEmailAndPassword(auth, email, password);
      console.log('✅ Firebase Auth succeeded:', fbUser.uid);

      // STEP 2: Try cached data first (for offline mode)
      console.log('🔍 Checking for cached user data...');
      const cachedData = await AsyncStorage.getItem('userData');
      if (cachedData) {
        try {
          const userData = JSON.parse(cachedData);
          setUser(userData);
          console.log('✅ Loaded cached user data (offline mode)');
        } catch (cacheErr) {
          console.warn('⚠️ Cache parse error:', cacheErr);
        }
      }

      // STEP 3: Try to fetch from Firestore (with very short timeout)
      console.log('📥 Attempting to fetch user data from Firestore...');
      try {
        const userDocRef = doc(firestore, 'users', fbUser.uid);
        const userDocSnapshot = await Promise.race([
          getDoc(userDocRef),
          new Promise((_, reject) =>
            setTimeout(() => reject(new Error('Firestore fetch timeout')), 1000)  // Reduced to 1 second
          ),
        ]) as any;

        if (userDocSnapshot.exists()) {
          // ✅ Document found - load all user data
          const userData = userDocSnapshot.data() as User;
          setUser(userData);

          // Update cache
          await AsyncStorage.setItem('userData', JSON.stringify(userData));
          console.log('✅ User data refreshed from Firestore:', {
            name: userData.name,
            email: userData.email,
          });
        } else {
          // No document - use cached data if available
          console.warn('⚠️ User document not found in Firestore');
          if (!cachedData) {
            throw new Error('User document not found - please signup again');
          }
        }
      } catch (firestoreErr: any) {
        console.warn('⚠️ Firestore fetch failed:', firestoreErr.message);
        
        // If we already loaded cached data, don't fail
        if (cachedData) {
          console.log('✅ Continuing with cached data (Firestore unavailable)');
        } else {
          throw new Error('Could not load user data: ' + firestoreErr.message);
        }
      }

      console.log('✅ Login completed successfully');
    } catch (err: any) {
      const errorMessage = err.message || 'Login failed';
      console.error('❌ Login error:', errorMessage);
      setError(errorMessage);
      throw err;
    } finally {
      setLoading(false);
    }
  };

  const logout = async () => {
    try {
      setError(null);
      setLoading(true);
      
      if (!auth) throw new Error('Firebase not initialized');

      await signOut(auth);
      setUser(null);
      setCodeWordSet(false);
      await AsyncStorage.removeItem('userData');
      await AsyncStorage.removeItem('codeWord');
    } catch (err: any) {
      const errorMessage = err.message || 'Logout failed';
      setError(errorMessage);
    } finally {
      setLoading(false);
    }
  };

  const saveCodeWord = async (codeWord: string) => {
    try {
      setError(null);
      
      if (!firebaseUser || !firestore) {
        throw new Error('User not authenticated');
      }

      const codeWordData: CodeWord = {
        userId: firebaseUser.uid,
        codeWord,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };

      await setDoc(
        doc(firestore, 'settings', `${firebaseUser.uid}_codeword`),
        codeWordData
      );

      // Cache locally
      await AsyncStorage.setItem('codeWord', JSON.stringify(codeWordData));
      
      // Mark code word as set
      setCodeWordSet(true);
      console.log('✅ Code word saved successfully');
    } catch (err: any) {
      const errorMessage = err.message || 'Failed to save code word';
      console.error('❌ Code word save error:', errorMessage);
      setError(errorMessage);
      throw err;
    }
  };

  const updateCodeWord = async (codeWord: string) => {
    try {
      setError(null);
      
      if (!firebaseUser || !firestore) {
        throw new Error('User not authenticated');
      }

      if (!codeWord.trim()) {
        throw new Error('Code word cannot be empty');
      }

      const codeWordData: CodeWord = {
        userId: firebaseUser.uid,
        codeWord: codeWord.trim(),
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };

      await setDoc(
        doc(firestore, 'settings', `${firebaseUser.uid}_codeword`),
        codeWordData,
        { merge: true }
      );

      // Cache locally
      await AsyncStorage.setItem('codeWord', JSON.stringify(codeWordData));
      
      console.log('✅ Code word updated successfully');
    } catch (err: any) {
      const errorMessage = err.message || 'Failed to update code word';
      console.error('❌ Code word update error:', errorMessage);
      setError(errorMessage);
      throw err;
    }
  };

  const getCodeWord = async (): Promise<CodeWord | null> => {
    try {
      if (!firebaseUser || !firestore) return null;

      const docRef = doc(
        firestore,
        'settings',
        `${firebaseUser.uid}_codeword`
      );
      const docSnap = await getDoc(docRef);

      if (docSnap.exists()) {
        return docSnap.data() as CodeWord;
      }

      return null;
    } catch (err) {
      console.error('Failed to fetch code word:', err);
      return null;
    }
  };

  const updateUserData = async (updatedFields: Partial<User>) => {
    try {
      setError(null);

      if (!user || !firestore) {
        throw new Error('User not authenticated');
      }

      console.log('📝 Updating user data...');

      // Merge with existing data - prevents overwriting
      let updatedUserData: User = {
        ...user,
        ...updatedFields,
        updatedAt: Date.now(),
      };

      // ✅ IMPORTANT: Firestore doesn't accept undefined values
      // If whatsappNumbers is being updated, clean it up
      if (updatedUserData.whatsappNumbers) {
        const cleanedWhatsApp: any = {
          primary: updatedUserData.whatsappNumbers.primary,
        };
        if (updatedUserData.whatsappNumbers.secondary?.trim()) {
          cleanedWhatsApp.secondary = updatedUserData.whatsappNumbers.secondary;
        }
        if (updatedUserData.whatsappNumbers.tertiary?.trim()) {
          cleanedWhatsApp.tertiary = updatedUserData.whatsappNumbers.tertiary;
        }
        updatedUserData.whatsappNumbers = cleanedWhatsApp;
      }

      // Save to Firestore with merge:true (only updates specified fields)
      await Promise.race([
        setDoc(doc(firestore, 'users', user.id), updatedUserData, { merge: true }),
        new Promise((_, reject) =>
          setTimeout(() => reject(new Error('Update timeout')), 5000)
        ),
      ]);

      // Update local state
      setUser(updatedUserData);

      // Update cache
      await AsyncStorage.setItem('userData', JSON.stringify(updatedUserData));

      console.log('✅ User data updated successfully');
    } catch (err: any) {
      const errorMessage = err.message || 'Failed to update user data';
      console.error('❌ Update error:', errorMessage);
      setError(errorMessage);
      throw err;
    }
  };

  const clearError = () => {
    setError(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        firebaseUser,
        loading,
        error,
        codeWordSet,
        signup,
        login,
        logout,
        saveCodeWord,
        updateCodeWord,
        getCodeWord,
        updateUserData,
        clearError,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return context;
};
