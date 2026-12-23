import { writable } from 'svelte/store';

export type ApiStatus = 'online' | 'offline' | 'error' | 'maintenance';

export interface ApiError {
  message: string;
  statusCode?: number;
  endpoint?: string;
  /** Machine-readable code from the bot API, e.g. DATABASE_UNAVAILABLE */
  code?: string;
  timestamp: number;
}

interface ApiStatusState {
  status: ApiStatus;
  isOnline: boolean;
  lastError: ApiError | null;
  retryCount: number;
  lastSuccessfulRequest: number;
}

const createApiStatusStore = () => {
  const initialState: ApiStatusState = {
    status: 'online',
    isOnline: true,
    lastError: null,
    retryCount: 0,
    lastSuccessfulRequest: Date.now()
  };

  const { subscribe, set, update } = writable<ApiStatusState>(initialState);

  return {
    subscribe,
    
    // Mark API as online
    setOnline: () => {
      update(state => ({
        ...state,
        status: 'online',
        isOnline: true,
        lastError: null,
        retryCount: 0,
        lastSuccessfulRequest: Date.now()
      }));
    },

    // Mark API as offline
    setOffline: (error?: ApiError) => {
      update(state => ({
        ...state,
        status: 'offline',
        isOnline: false,
        lastError: error || {
          message: 'API is unreachable',
          timestamp: Date.now()
        }
      }));
    },

    // Mark API as having an error
    setError: (error: ApiError) => {
      update(state => ({
        ...state,
        status: 'error',
        isOnline: false,
        lastError: error,
        retryCount: state.retryCount + 1
      }));
    },

    // Mark API as in maintenance mode
    setMaintenance: (message?: string) => {
      update(state => ({
        ...state,
        status: 'maintenance',
        isOnline: false,
        lastError: {
          message: message || 'API is under maintenance',
          timestamp: Date.now()
        }
      }));
    },

    // Record successful request
    recordSuccess: () => {
      update(state => ({
        ...state,
        status: 'online',
        isOnline: true,
        lastError: null,
        retryCount: 0,
        lastSuccessfulRequest: Date.now()
      }));
    },

    // Reset store
    reset: () => {
      set(initialState);
    }
  };
};

export const apiStatus = createApiStatusStore();

// Helper to check if error is a network/API unavailability issue
export function isNetworkError(error: any): boolean {
  if (!error) return false;
  
  // Check for network errors
  if (error instanceof TypeError && error.message.includes('fetch')) {
    return true;
  }
  
  // Check for common API unavailability status codes
  const statusCode = error.status || error.statusCode;
  return statusCode === 0 || statusCode === 502 || statusCode === 503 || statusCode === 504;
}

// Helper to determine if we should show the global error overlay
export function shouldShowGlobalError(statusCode?: number): boolean {
  if (!statusCode) return true; // Network error
  
  // Show global error for server/network issues, not client errors
  return statusCode >= 500 || statusCode === 0;
}

