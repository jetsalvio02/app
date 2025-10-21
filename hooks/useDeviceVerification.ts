import { useState, useEffect } from 'react';
import { useAuth } from '../src/context/AuthContext';
import {
  getDeviceInfo,
  checkDeviceRegistration,
  verifyDeviceOwnership,
  registerDeviceToUser,
  updateDeviceActivity,
  DeviceInfo as DeviceInfoType
} from '../utils/device-security';

export const useDeviceVerification = () => {
  const { user } = useAuth();
  const [isVerifying, setIsVerifying] = useState(false);
  const [isVerified, setIsVerified] = useState(false);
  const [deviceInfo, setDeviceInfo] = useState<DeviceInfoType | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (user) {
      verifyDevice();
    }
  }, [user]);

  const verifyDevice = async () => {
    if (!user) return;

    try {
      setIsVerifying(true);
      setError(null);

      // Get current device information
      const currentDeviceInfo = await getDeviceInfo();
      setDeviceInfo(currentDeviceInfo);

      console.log('🔍 Verifying device for user:', user.uid, 'Device:', currentDeviceInfo.deviceId);

      // Check if device is already registered to another user
      const registrationCheck = await checkDeviceRegistration(currentDeviceInfo.deviceId, user.uid);

      if (registrationCheck.isRegistered) {
        // Device is registered to another user - block access
        const errorMsg = `Device already registered to ${registrationCheck.registeredUserName} (${registrationCheck.registeredUserEmail}). Please use a different device or contact admin.`;
        setError(errorMsg);
        setIsVerified(false);
        console.log('❌ Device verification failed - registered to another user');
        return;
      }

      // Check if device is registered to current user
      const isOwner = await verifyDeviceOwnership(user.uid, currentDeviceInfo.deviceId);

      if (isOwner) {
        // Device is registered to current user - allow access
        setIsVerified(true);
        console.log('✅ Device verification successful - device owned by user');

        // Update device activity
        await updateDeviceActivity(user.uid, currentDeviceInfo.deviceId);
      } else {
        // Device not registered - attempt to register it
        console.log('📝 Device not registered, attempting registration...');

        try {
          await registerDeviceToUser(
            user.uid,
            user.email,
            currentDeviceInfo,
            user.fullName,
            user.studentId
          );

          setIsVerified(true);
          console.log('✅ Device registration successful');
        } catch (registrationError) {
          const errorMsg = registrationError instanceof Error ? registrationError.message : 'Failed to register device';
          setError(errorMsg);
          setIsVerified(false);
          console.log('❌ Device registration failed:', errorMsg);
        }
      }
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : 'Device verification failed';
      setError(errorMsg);
      setIsVerified(false);
      console.log('❌ Device verification error:', errorMsg);
    } finally {
      setIsVerifying(false);
    }
  };

  return {
    isVerifying,
    isVerified,
    deviceInfo,
    error,
    verifyDevice,
  };
};
