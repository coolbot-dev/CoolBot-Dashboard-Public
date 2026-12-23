import { apiStatus, isNetworkError, shouldShowGlobalError } from '$lib/stores/apiStatus';

export interface ApiRequestOptions extends RequestInit {
  endpoint?: string;
  skipGlobalError?: boolean; // Don't show global error for this request
  silent?: boolean; // Don't update global status at all
}

/**
 * Enhanced fetch wrapper that handles global error state
 * Use this for all client-side API calls
 */
export async function apiRequest<T = any>(
  url: string, 
  options: ApiRequestOptions = {}
): Promise<T> {
  const { endpoint, skipGlobalError, silent, ...fetchOptions } = options;
  
  try {
    const response = await fetch(url, fetchOptions);
    
    // Record successful request if not silent
    if (!silent && response.ok) {
      apiStatus.recordSuccess();
    }
    
    // Handle error responses
    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      // Bot API errors are { error: { code, message } }; legacy ones use a string `error`
      const nested = errorData.error && typeof errorData.error === 'object' ? errorData.error : null;
      const error = {
        message:
          nested?.message ||
          (typeof errorData.error === 'string' ? errorData.error : undefined) ||
          errorData.message ||
          `Request failed with status ${response.status}`,
        statusCode: response.status,
        endpoint: endpoint || url,
        code: (nested?.code || errorData.code) as string | undefined,
        timestamp: Date.now()
      };
      
      // Update global status for server errors unless skipped
      if (!silent && !skipGlobalError && shouldShowGlobalError(response.status)) {
        if (error.code === 'DATABASE_UNAVAILABLE') {
          apiStatus.setError(error);
        } else if (response.status === 503) {
          apiStatus.setMaintenance(error.message);
        } else {
          apiStatus.setError(error);
        }
      }
      
      throw new Error(error.message);
    }
    
    const data = await response.json();
    return data as T;
    
  } catch (error: any) {
    // Handle network errors
    if (isNetworkError(error)) {
      if (!silent && !skipGlobalError) {
        apiStatus.setOffline({
          message: 'Unable to reach API server',
          endpoint: endpoint || url,
          timestamp: Date.now()
        });
      }
    }
    
    throw error;
  }
}

/**
 * Specialized wrapper for POST requests to internal API endpoints
 */
export async function postApiEndpoint<T = any>(
  endpoint: string,
  body: any,
  options: Omit<ApiRequestOptions, 'method' | 'body'> = {}
): Promise<T> {
  return apiRequest<T>(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...options.headers
    },
    body: JSON.stringify(body),
    endpoint,
    ...options
  });
}

/**
 * Specialized wrapper for GET requests to internal API endpoints
 */
export async function getApiEndpoint<T = any>(
  endpoint: string,
  options: Omit<ApiRequestOptions, 'method'> = {}
): Promise<T> {
  return apiRequest<T>(endpoint, {
    method: 'GET',
    endpoint,
    ...options
  });
}

/**
 * Check API health status
 */
export async function checkApiHealth(): Promise<boolean> {
  try {
    const response = await fetch('/api/health', {
      method: 'GET',
      cache: 'no-cache'
    });
    
    const isHealthy = response.ok;
    
    if (isHealthy) {
      apiStatus.setOnline();
    } else {
      const body = await response.json().catch(() => null);
      apiStatus.setError({
        message: body?.message || 'API health check failed',
        statusCode: response.status,
        endpoint: '/api/health',
        code: body?.code,
        timestamp: Date.now()
      });
    }
    
    return isHealthy;
  } catch (error) {
    apiStatus.setOffline({
      message: 'API is unreachable',
      endpoint: '/api/health',
      timestamp: Date.now()
    });
    return false;
  }
}

/**
 * Retry a failed request with exponential backoff
 */
export async function retryRequest<T>(
  requestFn: () => Promise<T>,
  maxRetries: number = 3,
  initialDelay: number = 1000
): Promise<T> {
  let lastError: Error | null = null;
  
  for (let i = 0; i < maxRetries; i++) {
    try {
      return await requestFn();
    } catch (error) {
      lastError = error as Error;
      
      // Don't retry on client errors (4xx)
      if (error instanceof Error && error.message.includes('40')) {
        throw error;
      }
      
      // Wait before retrying (exponential backoff)
      if (i < maxRetries - 1) {
        const delay = initialDelay * Math.pow(2, i);
        await new Promise(resolve => setTimeout(resolve, delay));
      }
    }
  }
  
  throw lastError || new Error('Max retries exceeded');
}

