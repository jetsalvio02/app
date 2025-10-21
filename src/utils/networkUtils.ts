import { Alert } from 'react-native';

/**
 * Network Utilities for handling connectivity and Firestore operations
 */

export interface NetworkState {
  isConnected: boolean;
  isInternetReachable: boolean | null;
  type: string;
}

export class NetworkUtils {
  private static retryAttempts = 3;
  private static retryDelay = 1000; // 1 second
  private static connectivityCheckUrl = 'https://www.google.com/favicon.ico'; // Small, reliable endpoint

  /**
   * Check current network connectivity by attempting a simple fetch
   */
  static async checkConnectivity(): Promise<NetworkState> {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 5000); // 5 second timeout

      const response = await fetch(this.connectivityCheckUrl, {
        method: 'HEAD',
        signal: controller.signal,
        cache: 'no-cache',
      });

      clearTimeout(timeoutId);

      const isConnected = response.ok;
      return {
        isConnected,
        isInternetReachable: isConnected,
        type: isConnected ? 'wifi' : 'none',
      };
    } catch (error) {
      console.error('[Network] Connectivity check failed:', error);
      return {
        isConnected: false,
        isInternetReachable: false,
        type: 'none',
      };
    }
  }

  /**
   * Wait for network connectivity
   */
  static async waitForConnectivity(timeoutMs: number = 30000): Promise<boolean> {
    const startTime = Date.now();

    while (Date.now() - startTime < timeoutMs) {
      const networkState = await this.checkConnectivity();
      if (networkState.isConnected && networkState.isInternetReachable) {
        return true;
      }
      await new Promise(resolve => setTimeout(resolve, 2000)); // Check every 2 seconds
    }

    return false;
  }

  /**
   * Execute a Firestore operation with retry logic
   */
  static async executeWithRetry<T>(
    operation: () => Promise<T>,
    operationName: string = 'Firestore operation',
    customRetryAttempts?: number
  ): Promise<T> {
    const maxAttempts = customRetryAttempts ?? this.retryAttempts;
    let lastError: any;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        // Check network connectivity before attempting
        const networkState = await this.checkConnectivity();
        if (!networkState.isConnected) {
          throw new Error('No network connection available');
        }

        console.log(`[Network] Attempting ${operationName} (attempt ${attempt}/${maxAttempts})`);
        const result = await operation();

        if (attempt > 1) {
          console.log(`[Network] ${operationName} succeeded on attempt ${attempt}`);
        }

        return result;

      } catch (error: any) {
        lastError = error;
        console.error(`[Network] ${operationName} failed on attempt ${attempt}:`, error);

        // Check if it's a network-related error
        const isNetworkError = this.isNetworkError(error);

        if (isNetworkError && attempt < maxAttempts) {
          console.log(`[Network] Retrying ${operationName} in ${this.retryDelay * attempt}ms...`);

          // Wait before retrying, with exponential backoff
          await new Promise(resolve => setTimeout(resolve, this.retryDelay * attempt));

          // Wait for connectivity if it's a network issue
          if (!await this.waitForConnectivity(5000)) {
            console.log('[Network] Connectivity not restored, continuing with retry...');
          }
        } else if (!isNetworkError || attempt === maxAttempts) {
          // Don't retry non-network errors or if we've exhausted retries
          break;
        }
      }
    }

    // If we get here, all retries failed
    console.error(`[Network] ${operationName} failed after ${maxAttempts} attempts`);
    throw lastError;
  }

  /**
   * Check if an error is network-related
   */
  private static isNetworkError(error: any): boolean {
    if (!error) return false;

    const errorMessage = error.message?.toLowerCase() || '';
    const errorCode = error.code?.toLowerCase() || '';

    // Common network error patterns
    const networkErrorPatterns = [
      'network',
      'timeout',
      'connection',
      'unreachable',
      'offline',
      'no internet',
      'failed to fetch',
      'firestore',
      'assertion failed',
      'unexpected state',
      'abort',
      'cancelled'
    ];

    return networkErrorPatterns.some(pattern =>
      errorMessage.includes(pattern) || errorCode.includes(pattern)
    );
  }

  /**
   * Show network error alert to user
   */
  static showNetworkErrorAlert(operation: string, error: any) {
    const isNetworkError = this.isNetworkError(error);

    let title = 'Operation Failed';
    let message = `Unable to complete ${operation}. Please try again.`;

    if (isNetworkError) {
      title = 'Network Error';
      message = 'Please check your internet connection and try again.';
    }

    Alert.alert(
      title,
      message,
      [
        { text: 'Retry', style: 'default' },
        { text: 'Cancel', style: 'cancel' }
      ]
    );
  }

  /**
   * Initialize basic network monitoring (limited without NetInfo)
   */
  static initializeNetworkMonitoring(callback?: (state: NetworkState) => void) {
    // Set up periodic connectivity checks
    const checkInterval = setInterval(async () => {
      const networkState = await this.checkConnectivity();
      callback?.(networkState);
    }, 30000); // Check every 30 seconds

    // Return cleanup function
    return () => clearInterval(checkInterval);
  }
}

export default NetworkUtils;
