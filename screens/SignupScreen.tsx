import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useAuth } from '../context/AuthContext';
import { validateSignupForm } from '../utils/validation';
import { SignupFormData } from '../types';

export default function SignupScreen() {
  const router = useRouter();
  const { signup, loading, error, clearError } = useAuth();
  const [formData, setFormData] = useState<SignupFormData>({
    name: '',
    email: '',
    password: '',
    confirmPassword: '',
    whatsappNumber1: '',
    whatsappNumber2: '',
    whatsappNumber3: '',
  });
  const [validationErrors, setValidationErrors] = useState<Record<string, string>>({});

  const handleSignup = async () => {
    clearError();
    const errors = validateSignupForm(formData);

    const errorMap: Record<string, string> = {};
    errors.forEach((err) => {
      errorMap[err.field] = err.message;
    });
    setValidationErrors(errorMap);

    if (errors.length === 0) {
      try {
        await signup(formData);
        // Navigate to code word screen after successful signup
        router.push('/codeword');
      } catch (err) {
        // Error is already set in context
      }
    }
  };

  const handleInputChange = (field: keyof SignupFormData, value: string) => {
    setFormData((prev) => ({
      ...prev,
      [field]: value,
    }));
    // Clear error for this field when user starts typing
    if (validationErrors[field]) {
      setValidationErrors((prev) => {
        const newErrors = { ...prev };
        delete newErrors[field];
        return newErrors;
      });
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      style={styles.container}
    >
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <View style={styles.header}>
          <Text style={styles.title}>Create Account</Text>
          <Text style={styles.subtitle}>Stay safe, stay connected</Text>
        </View>

        <View style={styles.form}>
          {error && (
            <View style={styles.errorContainer}>
              <Text style={styles.errorText}>{error}</Text>
            </View>
          )}

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Full Name</Text>
            <TextInput
              style={[
                styles.input,
                validationErrors.name && styles.inputError,
              ]}
              placeholder="Enter your name"
              placeholderTextColor="#888"
              value={formData.name}
              onChangeText={(value) => handleInputChange('name', value)}
              editable={!loading}
            />
            {validationErrors.name && (
              <Text style={styles.fieldError}>{validationErrors.name}</Text>
            )}
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Email</Text>
            <TextInput
              style={[
                styles.input,
                validationErrors.email && styles.inputError,
              ]}
              placeholder="Enter your email"
              placeholderTextColor="#888"
              value={formData.email}
              onChangeText={(value) => handleInputChange('email', value)}
              keyboardType="email-address"
              editable={!loading}
            />
            {validationErrors.email && (
              <Text style={styles.fieldError}>{validationErrors.email}</Text>
            )}
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Password</Text>
            <TextInput
              style={[
                styles.input,
                validationErrors.password && styles.inputError,
              ]}
              placeholder="At least 6 characters"
              placeholderTextColor="#888"
              value={formData.password}
              onChangeText={(value) => handleInputChange('password', value)}
              secureTextEntry
              editable={!loading}
            />
            {validationErrors.password && (
              <Text style={styles.fieldError}>{validationErrors.password}</Text>
            )}
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Confirm Password</Text>
            <TextInput
              style={[
                styles.input,
                validationErrors.confirmPassword && styles.inputError,
              ]}
              placeholder="Repeat your password"
              placeholderTextColor="#888"
              value={formData.confirmPassword}
              onChangeText={(value) => handleInputChange('confirmPassword', value)}
              secureTextEntry
              editable={!loading}
            />
            {validationErrors.confirmPassword && (
              <Text style={styles.fieldError}>
                {validationErrors.confirmPassword}
              </Text>
            )}
          </View>

          <View style={styles.sectionDivider} />

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Emergency Contacts</Text>
            <Text style={styles.sectionSubtitle}>
              Add WhatsApp numbers for emergency alerts
            </Text>
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Primary WhatsApp Number</Text>
            <TextInput
              style={[
                styles.input,
                validationErrors.whatsappNumber1 && styles.inputError,
              ]}
              placeholder="10-digit mobile number"
              placeholderTextColor="#888"
              value={formData.whatsappNumber1}
              onChangeText={(value) =>
                handleInputChange('whatsappNumber1', value)
              }
              keyboardType="phone-pad"
              editable={!loading}
            />
            {validationErrors.whatsappNumber1 && (
              <Text style={styles.fieldError}>
                {validationErrors.whatsappNumber1}
              </Text>
            )}
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Secondary WhatsApp Number (Optional)</Text>
            <TextInput
              style={[
                styles.input,
                validationErrors.whatsappNumber2 && styles.inputError,
              ]}
              placeholder="10-digit mobile number"
              placeholderTextColor="#888"
              value={formData.whatsappNumber2}
              onChangeText={(value) =>
                handleInputChange('whatsappNumber2', value)
              }
              keyboardType="phone-pad"
              editable={!loading}
            />
            {validationErrors.whatsappNumber2 && (
              <Text style={styles.fieldError}>
                {validationErrors.whatsappNumber2}
              </Text>
            )}
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Tertiary WhatsApp Number (Optional)</Text>
            <TextInput
              style={[
                styles.input,
                validationErrors.whatsappNumber3 && styles.inputError,
              ]}
              placeholder="10-digit mobile number"
              placeholderTextColor="#888"
              value={formData.whatsappNumber3}
              onChangeText={(value) =>
                handleInputChange('whatsappNumber3', value)
              }
              keyboardType="phone-pad"
              editable={!loading}
            />
            {validationErrors.whatsappNumber3 && (
              <Text style={styles.fieldError}>
                {validationErrors.whatsappNumber3}
              </Text>
            )}
          </View>

          <TouchableOpacity
            style={[styles.button, loading && styles.buttonDisabled]}
            onPress={handleSignup}
            disabled={loading}
          >
            {loading ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.buttonText}>Continue</Text>
            )}
          </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0A1A2F',
  },
  scrollContent: {
    flexGrow: 1,
    padding: 20,
    paddingTop: 40,
  },
  header: {
    marginBottom: 30,
  },
  title: {
    fontSize: 36,
    fontWeight: 'bold',
    color: '#00D9FF',
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 14,
    color: '#888',
  },
  form: {
    gap: 16,
    marginBottom: 40,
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
    borderWidth: 1,
    borderColor: '#00D9FF',
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 12,
    color: '#FFF',
    fontSize: 16,
  },
  inputError: {
    borderColor: '#FF6B6B',
  },
  fieldError: {
    color: '#FF6B6B',
    fontSize: 12,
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
  sectionDivider: {
    height: 1,
    backgroundColor: '#1A2F4F',
    marginVertical: 10,
  },
  section: {
    marginVertical: 10,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#00D9FF',
    marginBottom: 4,
  },
  sectionSubtitle: {
    fontSize: 12,
    color: '#888',
  },
  button: {
    backgroundColor: '#00D9FF',
    paddingVertical: 14,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 20,
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  buttonText: {
    color: '#0A1A2F',
    fontSize: 16,
    fontWeight: 'bold',
  },
});
