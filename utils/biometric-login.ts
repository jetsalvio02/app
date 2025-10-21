import * as SecureStore from 'expo-secure-store';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { authenticateWithBiometrics } from './biometric-auth';

const EMAIL_KEY = 'biometric_email';
const PASSWORD_KEY = 'biometric_password';

export interface StoredCredentials {
  email: string;
  password: string;
}

// Store credentials securely when biometric is enabled
export const storeBiometricCredentials = async (email: string, password: string): Promise<void> => {
  try {
    // Store email in regular storage (not sensitive)
    await AsyncStorage.setItem(EMAIL_KEY, email);
    // Store password in secure store (biometric protected if available)
    await SecureStore.setItemAsync(PASSWORD_KEY, password, {
      keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
    });
    console.log('✅ Biometric credentials stored securely');
  } catch (error) {
    console.error('❌ Failed to store biometric credentials:', error);
    throw error;
  }
};

// Retrieve stored credentials
export const getBiometricCredentials = async (): Promise<StoredCredentials | null> => {
  try {
    const email = await AsyncStorage.getItem(EMAIL_KEY);
    const password = await SecureStore.getItemAsync(PASSWORD_KEY);

    if (email && password) {
      return { email, password };
    }
    return null;
  } catch (error) {
    console.error('❌ Failed to retrieve biometric credentials:', error);
    return null;
  }
};

// Clear stored credentials when biometric is disabled
export const clearBiometricCredentials = async (): Promise<void> => {
  try {
    await AsyncStorage.removeItem(EMAIL_KEY);
    await SecureStore.deleteItemAsync(PASSWORD_KEY);
    console.log('✅ Biometric credentials cleared');
  } catch (error) {
    console.error('❌ Failed to clear biometric credentials:', error);
  }
};

// Check if biometric credentials are available
export const hasBiometricCredentials = async (): Promise<boolean> => {
  const credentials = await getBiometricCredentials();
  return credentials !== null;
};

// Perform biometric login
export const performBiometricLogin = async (): Promise<StoredCredentials | null> => {
  try {
    // First check if credentials are stored
    const credentials = await getBiometricCredentials();
    if (!credentials) {
      console.log('❌ No stored biometric credentials found');
      return null;
    }

    // Authenticate with biometrics
    const authResult = await authenticateWithBiometrics('Authenticate to login');
    if (!authResult.success) {
      console.log('❌ Biometric authentication failed');
      return null;
    }

    console.log('✅ Biometric authentication successful, retrieving credentials');
    return credentials;
  } catch (error) {
    console.error('❌ Biometric login error:', error);
    return null;
  }
};
