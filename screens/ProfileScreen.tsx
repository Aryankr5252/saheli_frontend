import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  TextInput,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { useAuth } from '../context/AuthContext';
import { useRouter } from 'expo-router';

export default function ProfileScreen() {
  const { user, logout, updateUserData, updateCodeWord } = useAuth();
  const router = useRouter();

  // Form states
  const [name, setName] = useState(user?.name || '');
  const [email, setEmail] = useState(user?.email || '');
  const [phone1, setPhone1] = useState(user?.whatsappNumbers?.primary || '');
  const [phone2, setPhone2] = useState(user?.whatsappNumbers?.secondary || '');
  const [phone3, setPhone3] = useState(user?.whatsappNumbers?.tertiary || '');
  const [codeWord, setCodeWord] = useState('');
  const [showCodeWordEdit, setShowCodeWordEdit] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);

  const handleSaveProfile = async () => {
    try {
      setLoading(true);
      setSaveSuccess(false);

      if (!name.trim()) {
        Alert.alert('Error', 'Please enter your name');
        return;
      }

      if (!phone1.trim()) {
        Alert.alert('Error', 'Please enter at least one emergency contact');
        return;
      }

      if (!user?.id) {
        throw new Error('User not authenticated');
      }

      // ✅ IMPORTANT: Only include WhatsApp numbers that have values
      const whatsappNumbers: any = {
        primary: phone1.trim(),
      };
      if (phone2.trim()) {
        whatsappNumbers.secondary = phone2.trim();
      }
      if (phone3.trim()) {
        whatsappNumbers.tertiary = phone3.trim();
      }

      // Prepare updated user data
      const updatedData = {
        name: name.trim(),
        whatsappNumbers,
      };

      // Use AuthContext method to update user data
      console.log('💾 Saving profile...');
      await updateUserData(updatedData);

      console.log('✅ Profile saved successfully');
      setSaveSuccess(true);

      // Show success message
      Alert.alert('✅ Success', 'Your profile has been updated!', [
        { text: 'OK', onPress: () => router.back() }
      ]);
    } catch (error) {
      console.error('❌ Save profile error:', error);
      Alert.alert(
        'Error',
        error instanceof Error ? error.message : 'Failed to save profile'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = async () => {
    try {
      Alert.alert('Logout', 'Are you sure you want to logout?', [
        { text: 'Cancel' },
        {
          text: 'Logout',
          onPress: async () => {
            await logout();
            router.replace('/login');
          },
        },
      ]);
    } catch (error) {
      console.error('Logout error:', error);
    }
  };

  const handleUpdateCodeWord = async () => {
    try {
      if (!codeWord.trim()) {
        Alert.alert('Error', 'Please enter a code word');
        return;
      }

      setLoading(true);
      await updateCodeWord(codeWord.trim());
      
      Alert.alert('✅ Success', 'Code word updated successfully!', [
        { text: 'OK', onPress: () => {
          setCodeWord('');
          setShowCodeWordEdit(false);
        }}
      ]);
    } catch (error) {
      Alert.alert(
        'Error',
        error instanceof Error ? error.message : 'Failed to update code word'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => router.back()}
        >
          <Text style={styles.backButtonText}>← Back</Text>
        </TouchableOpacity>
        <Text style={styles.title}>Edit Profile</Text>
      </View>

      {/* Profile Info Section */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>👤 Personal Information</Text>

        {/* Name */}
        <View style={styles.inputGroup}>
          <Text style={styles.label}>Full Name</Text>
          <TextInput
            style={styles.input}
            placeholder="Enter your name"
            placeholderTextColor="#666"
            value={name}
            onChangeText={setName}
            editable={!loading}
          />
        </View>

        {/* Email (Read-only) */}
        <View style={styles.inputGroup}>
          <Text style={styles.label}>Email</Text>
          <View style={styles.readOnlyInput}>
            <Text style={styles.readOnlyText}>{email}</Text>
            <Text style={styles.readOnlyHint}>(Cannot be changed)</Text>
          </View>
        </View>
      </View>

      {/* Emergency Contacts Section */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>🚨 Emergency Contacts (WhatsApp)</Text>

        {/* Primary Contact */}
        <View style={styles.inputGroup}>
          <Text style={styles.label}>Primary Contact (Required) *</Text>
          <TextInput
            style={[styles.input, styles.inputRequired]}
            placeholder="9876543210 or +919876543210"
            placeholderTextColor="#666"
            value={phone1}
            onChangeText={setPhone1}
            keyboardType="phone-pad"
            editable={!loading}
          />
          <Text style={styles.hint}>First person to receive SOS alerts</Text>
        </View>

        {/* Secondary Contact */}
        <View style={styles.inputGroup}>
          <Text style={styles.label}>Secondary Contact (Optional)</Text>
          <TextInput
            style={styles.input}
            placeholder="9876543210 or +919876543210"
            placeholderTextColor="#666"
            value={phone2}
            onChangeText={setPhone2}
            keyboardType="phone-pad"
            editable={!loading}
          />
          <Text style={styles.hint}>Second person to receive alerts</Text>
        </View>

        {/* Tertiary Contact */}
        <View style={styles.inputGroup}>
          <Text style={styles.label}>Tertiary Contact (Optional)</Text>
          <TextInput
            style={styles.input}
            placeholder="9876543210 or +919876543210"
            placeholderTextColor="#666"
            value={phone3}
            onChangeText={setPhone3}
            keyboardType="phone-pad"
            editable={!loading}
          />
          <Text style={styles.hint}>Third person to receive alerts</Text>
        </View>
      </View>

      {/* Code Word Section */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>🔐 Code Word for Discreet Alerts</Text>
        <Text style={styles.sectionHint}>
          Your code word allows you to send silent SOS alerts by speaking it when someone hands you their phone
        </Text>

        {!showCodeWordEdit ? (
          <TouchableOpacity
            style={styles.editCodeWordButton}
            onPress={() => setShowCodeWordEdit(true)}
          >
            <Text style={styles.editCodeWordButtonText}>✏️ Edit Code Word</Text>
          </TouchableOpacity>
        ) : (
          <View style={styles.inputGroup}>
            <Text style={styles.label}>Enter New Code Word *</Text>
            <TextInput
              style={styles.input}
              placeholder="Enter a memorable code word"
              placeholderTextColor="#666"
              value={codeWord}
              onChangeText={setCodeWord}
              editable={!loading}
              secureTextEntry={false}
            />
            <Text style={styles.hint}>You will need this to send silent SOS alerts</Text>
            
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
              <TouchableOpacity
                style={[styles.updateCodeWordButton, loading && styles.buttonDisabled]}
                onPress={handleUpdateCodeWord}
                disabled={loading}
              >
                {loading ? (
                  <ActivityIndicator size="small" color="#FFF" />
                ) : (
                  <Text style={styles.updateCodeWordButtonText}>💾 Update</Text>
                )}
              </TouchableOpacity>
              
              <TouchableOpacity
                style={styles.cancelCodeWordButton}
                onPress={() => {
                  setCodeWord('');
                  setShowCodeWordEdit(false);
                }}
                disabled={loading}
              >
                <Text style={styles.cancelCodeWordButtonText}>Cancel</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}
      </View>

      {/* Save Success Message */}
      {saveSuccess && (
        <View style={styles.successMessage}>
          <Text style={styles.successText}>✅ Profile updated successfully!</Text>
        </View>
      )}

      {/* Action Buttons */}
      <View style={styles.buttonContainer}>
        <TouchableOpacity
          style={[styles.saveButton, loading && styles.buttonDisabled]}
          onPress={handleSaveProfile}
          disabled={loading}
        >
          {loading ? (
            <ActivityIndicator size="small" color="#FFF" />
          ) : (
            <Text style={styles.saveButtonText}>💾 Save Profile</Text>
          )}
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.logoutButton}
          onPress={handleLogout}
          disabled={loading}
        >
          <Text style={styles.logoutButtonText}>Logout</Text>
        </TouchableOpacity>
      </View>

      {/* Info Box */}
      <View style={styles.infoBox}>
        <Text style={styles.infoTitle}>ℹ️ Important Information</Text>
        <Text style={styles.infoText}>
          • Your primary emergency contact will receive SOS alerts from your phone
        </Text>
        <Text style={styles.infoText}>
          • WhatsApp must be installed on their device
        </Text>
        <Text style={styles.infoText}>
          • Phone numbers should include country code (+91 for India)
        </Text>
        <Text style={styles.infoText}>
          • Changes are saved to cloud and synced across devices
        </Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0F1419',
  },
  content: {
    padding: 16,
    paddingTop: 24,
    paddingBottom: 40,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 36,
    gap: 12,
    paddingVertical: 12,
    paddingBottom: 20,
  },
  backButton: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 8,
    backgroundColor: 'rgba(0, 217, 255, 0.1)',
  },
  backButtonText: {
    color: '#00D9FF',
    fontSize: 14,
    fontWeight: '700',
  },
  title: {
    fontSize: 28,
    fontWeight: '800',
    color: '#FFF',
    flex: 1,
    letterSpacing: -0.5,
  },

  // Section Styling - IMPROVED
  section: {
    backgroundColor: 'rgba(0, 217, 255, 0.05)',
    borderLeftWidth: 4,
    borderLeftColor: '#00D9FF',
    paddingHorizontal: 18,
    paddingVertical: 20,
    marginBottom: 28,
    borderRadius: 12,
    gap: 18,
    borderWidth: 1,
    borderColor: 'rgba(0, 217, 255, 0.15)',
    shadowColor: '#00D9FF',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 3,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#00D9FF',
    marginBottom: 4,
    letterSpacing: -0.3,
  },

  // Input Group - IMPROVED
  inputGroup: {
    gap: 10,
  },
  label: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFF',
    marginBottom: 2,
  },
  input: {
    backgroundColor: '#0F1419',
    borderWidth: 1.5,
    borderColor: 'rgba(0, 217, 255, 0.3)',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 13,
    color: '#FFF',
    fontSize: 14,
    fontWeight: '500',
  },
  inputRequired: {
    borderColor: '#FFB626',
    borderWidth: 2,
  },
  hint: {
    fontSize: 12,
    color: 'rgba(255, 255, 255, 0.5)',
    fontStyle: 'italic',
    marginTop: 2,
  },

  // Read-only Input
  readOnlyInput: {
    backgroundColor: 'rgba(0, 217, 255, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(0, 217, 255, 0.2)',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 13,
    gap: 6,
  },
  readOnlyText: {
    color: '#FFF',
    fontSize: 14,
    fontWeight: '600',
  },
  readOnlyHint: {
    fontSize: 12,
    color: 'rgba(255, 255, 255, 0.5)',
    fontStyle: 'italic',
  },

  // Buttons - IMPROVED
  buttonContainer: {
    gap: 14,
    marginBottom: 28,
    marginTop: 12,
  },
  saveButton: {
    backgroundColor: '#00D9FF',
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#00D9FF',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 12,
    elevation: 6,
  },
  saveButtonText: {
    color: '#0F1419',
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  logoutButton: {
    backgroundColor: 'rgba(255, 107, 107, 0.9)',
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: 'center',
    shadowColor: '#FF6B6B',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 12,
    elevation: 6,
  },
  logoutButtonText: {
    color: '#FFF',
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  buttonDisabled: {
    opacity: 0.6,
  },

  // Code Word Buttons - IMPROVED
  editCodeWordButton: {
    backgroundColor: 'rgba(0, 217, 255, 0.15)',
    borderWidth: 2,
    borderColor: '#00D9FF',
    paddingVertical: 14,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 4,
  },
  editCodeWordButtonText: {
    color: '#00D9FF',
    fontSize: 15,
    fontWeight: '700',
  },
  updateCodeWordButton: {
    flex: 1,
    backgroundColor: '#9D00FF',
    paddingVertical: 14,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#9D00FF',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  updateCodeWordButtonText: {
    color: '#FFF',
    fontSize: 14,
    fontWeight: '700',
  },
  cancelCodeWordButton: {
    flex: 1,
    backgroundColor: 'rgba(100, 100, 100, 0.4)',
    paddingVertical: 14,
    borderRadius: 10,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
  },
  cancelCodeWordButtonText: {
    color: '#FFF',
    fontSize: 14,
    fontWeight: '700',
  },
  sectionHint: {
    fontSize: 13,
    color: 'rgba(255, 255, 255, 0.6)',
    fontStyle: 'italic',
    lineHeight: 18,
  },
  successMessage: {
    backgroundColor: 'rgba(0, 217, 255, 0.15)',
    borderLeftWidth: 4,
    borderLeftColor: '#00D9FF',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderRadius: 10,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: 'rgba(0, 217, 255, 0.3)',
  },
  successText: {
    color: '#00D9FF',
    fontSize: 14,
    fontWeight: '700',
  },

  // Info Box - IMPROVED
  infoBox: {
    backgroundColor: 'rgba(255, 182, 38, 0.12)',
    borderLeftWidth: 4,
    borderLeftColor: '#FFB626',
    paddingHorizontal: 16,
    paddingVertical: 16,
    borderRadius: 10,
    gap: 10,
    borderWidth: 1,
    borderColor: 'rgba(255, 182, 38, 0.2)',
  },
  infoTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#FFB626',
    marginBottom: 4,
  },
  infoText: {
    fontSize: 12,
    color: 'rgba(255, 255, 255, 0.7)',
    lineHeight: 18,
  },
});
