<script lang="ts">
  interface ApiTestResultData {
    success: boolean;
    status_code: number;
    response_body: string;
    error: string | null;
    request_url: string;
    request_method: string;
  }

  interface Props {
    result: ApiTestResultData;
  }

  let { result }: Props = $props();

  let activeTab = $state('response');

  function formatJson(jsonString: string): string {
    try {
      const parsed = JSON.parse(jsonString);
      return JSON.stringify(parsed, null, 2);
    } catch {
      return jsonString; // Return as-is if not valid JSON
    }
  }

  function isJsonString(str: string): boolean {
    try {
      JSON.parse(str);
      return true;
    } catch {
      return false;
    }
  }
</script>

<div class="api-test-result">
  <div class="result-header">
    <h4>Test Result</h4>
    <div class="status-indicator">
      <span class={`status ${result.success ? 'success' : 'error'}`}>
        {result.success ? '✓ Success' : '✗ Failed'}
      </span>
      <span class="status-code">Status: {result.status_code}</span>
    </div>
  </div>

  <div class="result-tabs">
    <button
      class="tab-button"
      class:active={activeTab === 'response'}
      onclick={() => activeTab = 'response'}
    >
      Response Body
    </button>
    <button
      class="tab-button"
      class:active={activeTab === 'details'}
      onclick={() => activeTab = 'details'}
    >
      Request Details
    </button>
    <button
      class="tab-button"
      class:active={activeTab === 'raw'}
      onclick={() => activeTab = 'raw'}
    >
      Raw Response
    </button>
  </div>

  <div class="result-content">
    {#if activeTab === 'response'}
      <div class="response-body">
        <h5>Response Body</h5>
        <div class="response-content">
          {#if isJsonString(result.response_body)}
            <pre class="json-display">{formatJson(result.response_body)}</pre>
          {:else}
            <pre class="text-display">{result.response_body}</pre>
          {/if}
        </div>
      </div>
    {:else if activeTab === 'details'}
      <div class="request-details">
        <div class="detail-item">
          <strong>URL:</strong> <span class="detail-value">{result.request_url}</span>
        </div>
        <div class="detail-item">
          <strong>Method:</strong> <span class="detail-value">{result.request_method}</span>
        </div>
        <div class="detail-item">
          <strong>Status Code:</strong> 
          <span class="detail-value status-{result.status_code >= 200 && result.status_code < 300 ? 'success' : 'error'}">
            {result.status_code}
          </span>
        </div>
        <div class="detail-item">
          <strong>Success:</strong> 
          <span class="detail-value">{result.success ? 'Yes' : 'No'}</span>
        </div>
        {#if result.error}
          <div class="detail-item error">
            <strong>Error:</strong> <span class="detail-value">{result.error}</span>
          </div>
        {/if}
      </div>
    {:else if activeTab === 'raw'}
      <div class="raw-response">
        <h5>Raw Response</h5>
        <pre class="raw-display">{JSON.stringify(result, null, 2)}</pre>
      </div>
    {/if}
  </div>
</div>

<style>
  .api-test-result {
    margin-top: 16px;
    border: 1px solid rgba(255, 255, 255, 0.1);
    border-radius: 8px;
    background: rgba(255, 255, 255, 0.02);
    overflow: hidden;
  }

  .result-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 12px 16px;
    border-bottom: 1px solid rgba(255, 255, 255, 0.1);
    background: rgba(255, 255, 255, 0.05);
  }

  .result-header h4 {
    margin: 0;
    color: #ffffff;
    font-size: 1rem;
  }

  .status-indicator {
    display: flex;
    align-items: center;
    gap: 12px;
  }

  .status {
    padding: 4px 8px;
    border-radius: 4px;
    font-size: 0.8rem;
    font-weight: 500;
  }

  .status.success {
    background: rgba(76, 175, 80, 0.2);
    color: #4caf50;
    border: 1px solid rgba(76, 175, 80, 0.3);
  }

  .status.error {
    background: rgba(244, 67, 54, 0.2);
    color: #f44336;
    border: 1px solid rgba(244, 67, 54, 0.3);
  }

  .status-code {
    color: #ccc;
    font-size: 0.85rem;
  }

  .result-tabs {
    display: flex;
    border-bottom: 1px solid rgba(255, 255, 255, 0.1);
  }

  .tab-button {
    flex: 1;
    padding: 10px 16px;
    background: none;
    border: none;
    color: #ccc;
    font-size: 0.85rem;
    cursor: pointer;
    transition: all 0.2s ease;
    border-bottom: 2px solid transparent;
  }

  .tab-button:hover {
    background: rgba(255, 255, 255, 0.05);
    color: #fff;
  }

  .tab-button.active {
    color: #5aa0ff;
    border-bottom-color: #5aa0ff;
    background: rgba(90, 160, 255, 0.05);
  }

  .result-content {
    padding: 16px;
  }

  .result-content h5 {
    margin: 0 0 12px 0;
    color: #ffffff;
    font-size: 0.9rem;
  }

  .response-content {
    background: rgba(0, 0, 0, 0.3);
    border-radius: 6px;
    overflow: hidden;
  }

  .json-display,
  .text-display,
  .raw-display {
    margin: 0;
    padding: 12px;
    color: #e0e0e0;
    font-family: var(--font-mono);
    font-size: 0.8rem;
    line-height: 1.4;
    overflow-x: auto;
    white-space: pre-wrap;
    word-break: break-word;
    max-height: 300px;
    overflow-y: auto;
  }

  .json-display {
    color: #ffd166;
  }

  .request-details {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .detail-item {
    display: flex;
    gap: 8px;
    padding: 6px 0;
    border-bottom: 1px solid rgba(255, 255, 255, 0.05);
  }

  .detail-item:last-child {
    border-bottom: none;
  }

  .detail-item strong {
    color: #ffffff;
    font-weight: 500;
    min-width: 100px;
  }

  .detail-value {
    color: #ccc;
    flex: 1;
  }

  .detail-item.error {
    background: rgba(244, 67, 54, 0.1);
    padding: 8px;
    border-radius: 4px;
    border-bottom: none;
  }

  .detail-item.error strong {
    color: #f44336;
  }

  .detail-item.error .detail-value {
    color: #ffcdd2;
  }

  .status-success {
    color: #4caf50;
    font-weight: 500;
  }

  .status-error {
    color: #f44336;
    font-weight: 500;
  }
</style>

