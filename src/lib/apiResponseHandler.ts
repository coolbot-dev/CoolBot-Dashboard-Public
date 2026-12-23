/**
 * Unified API response handler for standardized CoolBot API responses
 */

export interface StandardizedResponse<T> {
  success: boolean;
  data?: T;
  error?: {
    code: string;
    message: string;
    field?: string;
  };
  meta: {
    requestId: string;
    timestamp: number;
    version: string;
    endpoint?: string;
  };
}

export interface LegacyResponse<T> {
  // Legacy responses can be any format
  [key: string]: any;
}

/**
 * Unified response handler that works with both standardized and legacy responses
 */
export class ApiResponseHandler {
  /**
   * Handle API response with automatic format detection
   */
  static async handleResponse<T>(
    response: Response,
    legacyHandler?: (data: any) => T
  ): Promise<T> {
    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(this.parseErrorMessage(errorText));
    }

    // Clone the response so we can read it multiple times if needed
    const clonedResponse = response.clone();
    const data = await response.json();

    // Check if it's a standardized response
    if (this.isStandardizedResponse(data)) {
      if (!data.success) {
        // For standardized error responses, throw with the error message
        const errorMessage = data.error?.message || 'API request failed';
        throw new Error(errorMessage);
      }
      return data.data;
    }

    // Handle legacy responses
    if (legacyHandler) {
      return legacyHandler(data);
    }

    // Default legacy handling - return data as-is
    return data;
  }

  /**
   * Handle standardized response specifically
   */
  static async handleStandardizedResponse<T>(response: Response): Promise<T> {
    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(this.parseErrorMessage(errorText));
    }

    const data: StandardizedResponse<T> = await response.json();

    if (!data.success) {
      throw new Error(data.error?.message || 'API request failed');
    }

    return data.data!;
  }

  /**
   * Handle batch API responses
   */
  static async handleBatchResponse<T>(response: Response): Promise<Array<{
    endpoint: string;
    success: boolean;
    data?: T;
    error?: string;
  }>> {
    const result = await this.handleStandardizedResponse<{
      endpoint: string;
      success: boolean;
      data?: T;
      error?: string;
    }[]>(response);

    return result;
  }

  /**
   * Check if response follows standardized format
   */
  private static isStandardizedResponse(data: any): data is StandardizedResponse<any> {
    return (
      typeof data === 'object' &&
      data !== null &&
      typeof data.success === 'boolean' &&
      typeof data.meta === 'object' &&
      data.meta !== null &&
      typeof data.meta.requestId === 'string'
    );
  }

  /**
   * Parse error message from various response formats
   */
  private static parseErrorMessage(errorText: string): string {
    try {
      const parsed = JSON.parse(errorText);

      // Standardized error format
      if (parsed.error && parsed.error.message) {
        return parsed.error.message;
      }

      // Legacy error format
      if (parsed.error) {
        return parsed.error;
      }

      // Fallback to raw text
      return errorText;
    } catch {
      // Not JSON, return as-is
      return errorText;
    }
  }

  /**
   * Extract request ID from response headers or body
   */
  static extractRequestId(response: Response, responseData?: any): string | null {
    // Check response headers first
    const headerRequestId = response.headers.get('X-Request-ID');
    if (headerRequestId) {
      return headerRequestId;
    }

    // Check response body for standardized format
    if (responseData && responseData.meta && responseData.meta.requestId) {
      return responseData.meta.requestId;
    }

    return null;
  }

  /**
   * Create a batch request payload
   */
  static createBatchRequest(requests: Array<{
    method: 'GET' | 'POST';
    endpoint: string;
    params: Record<string, any>;
  }>) {
    return {
      requests: requests.map(req => ({
        method: req.method,
        endpoint: req.endpoint,
        params: req.params
      }))
    };
  }
}

/**
 * Legacy response handlers for specific endpoints
 */
export const LegacyHandlers = {
  /**
   * Handle boolean responses (like isTrackr, canCreateRoster, etc.)
   */
  booleanResponse: (data: any): boolean => {
    if (typeof data === 'boolean') return data;
    if (typeof data === 'string') return data === 'true';
    if (data === 200) return true;
    return Boolean(data);
  },

  /**
   * Handle status responses
   */
  statusResponse: (data: any): { state: string; info: string } => {
    if (typeof data === 'object' && data.state) {
      return data;
    }
    // Default status
    return { state: 'ONLINE', info: 'API operational' };
  },

  /**
   * Handle permission responses
   */
  permissionsResponse: (data: any): {
    timelines: boolean;
    manage: boolean;
    rosters: boolean;
    activity: boolean;
    trackr: boolean;
  } => {
    if (typeof data === 'object') {
      return {
        timelines: Boolean(data.timelines),
        manage: Boolean(data.manage),
        rosters: Boolean(data.rosters),
        activity: Boolean(data.activity),
        trackr: Boolean(data.trackr)
      };
    }
    return {
      timelines: false,
      manage: false,
      rosters: false,
      activity: false,
      trackr: false
    };
  }
};
