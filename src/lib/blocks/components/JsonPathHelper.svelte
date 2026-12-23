<script lang="ts">
  interface JsonPathPattern {
    name: string;
    pattern: string;
    description: string;
    example: string;
  }

  interface Props {
    onSelectPattern: (pattern: string) => void;
    currentPath: string;
  }

  let { onSelectPattern, currentPath }: Props = $props();

  let searchTerm = $state('');
  let selectedPattern = $state<JsonPathPattern | null>(null);

  const commonJsonPathPatterns: JsonPathPattern[] = [
    {
      name: "Object Property",
      pattern: "$.propertyName",
      description: "Access a property of the root object",
      example: "$.user.name"
    },
    {
      name: "Array Element",
      pattern: "$[index]",
      description: "Access an element by index",
      example: "$.users[0]"
    },
    {
      name: "Nested Property",
      pattern: "$.parent.child",
      description: "Access nested properties",
      example: "$.user.profile.email"
    },
    {
      name: "Array Property",
      pattern: "$.array[*].property",
      description: "Get property from all array elements",
      example: "$.users[*].name"
    },
    {
      name: "Filter Array",
      pattern: "$.array[?(@.property == 'value')]",
      description: "Filter array elements by condition",
      example: "$.users[?(@.active == true)]"
    },
    {
      name: "Array Length",
      pattern: "$.array.length()",
      description: "Get array length",
      example: "$.users.length()"
    },
    {
      name: "Multiple Properties",
      pattern: "$.prop1, $.prop2",
      description: "Select multiple properties",
      example: "$.user.name, $.user.email"
    },
    {
      name: "Last Array Element",
      pattern: "$.array[-1]",
      description: "Get the last element of an array",
      example: "$.users[-1]"
    },
    {
      name: "Array Slice",
      pattern: "$.array[0:3]",
      description: "Get a slice of array elements",
      example: "$.users[0:3]"
    },
    {
      name: "Property Exists",
      pattern: "$.array[?(@.property)]",
      description: "Filter where property exists",
      example: "$.users[?(@.email)]"
    }
  ];

  let filteredPatterns = $derived(commonJsonPathPatterns.filter(pattern =>
    pattern.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    pattern.description.toLowerCase().includes(searchTerm.toLowerCase()) ||
    pattern.pattern.toLowerCase().includes(searchTerm.toLowerCase())
  ));

  function handlePatternSelect(pattern: JsonPathPattern) {
    selectedPattern = pattern;
    onSelectPattern(pattern.pattern);
  }

  function insertIntoCurrentPath(pattern: string) {
    if (currentPath) {
      // If there's already a path, append the pattern
      const newPath = currentPath + pattern.replace('$', '');
      onSelectPattern(newPath);
    } else {
      // If no current path, use the pattern as-is
      onSelectPattern(pattern);
    }
  }
</script>

<div class="jsonpath-helper">
  <div class="helper-header">
    <h4>JSONPath Helper</h4>
    <input
      type="text"
      class="form-input"
      placeholder="Search patterns..."
      bind:value={searchTerm}
    />
  </div>

  <div class="patterns-list">
    {#each filteredPatterns as pattern (pattern.name)}
      <div
        class="pattern-item"
        class:selected={selectedPattern === pattern}
        onclick={() => handlePatternSelect(pattern)}
        onkeydown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handlePatternSelect(pattern); } }}
        role="button"
        tabindex="0"
      >
        <div class="pattern-header">
          <div class="pattern-name">{pattern.name}</div>
          <code class="pattern-pattern">{pattern.pattern}</code>
        </div>
        <div class="pattern-description">{pattern.description}</div>
        <div class="pattern-example">
          <strong>Example:</strong> <code>{pattern.example}</code>
        </div>
      </div>
    {/each}
  </div>

  {#if selectedPattern}
    <div class="pattern-details">
      <h5>Selected Pattern: {selectedPattern.name}</h5>
      <p>{selectedPattern.description}</p>
      <div class="pattern-actions">
        <button 
          class="btn btn-primary btn-sm"
          onclick={() => selectedPattern && onSelectPattern(selectedPattern.pattern)}
        >
          Use Pattern
        </button>
        <button 
          class="btn btn-secondary btn-sm"
          onclick={() => selectedPattern && insertIntoCurrentPath(selectedPattern.pattern)}
        >
          Append to Current
        </button>
      </div>
    </div>
  {/if}

  {#if filteredPatterns.length === 0}
    <div class="no-results">
      No patterns found matching "{searchTerm}"
    </div>
  {/if}
</div>

<style>
  .jsonpath-helper {
    border: 1px solid rgba(255, 255, 255, 0.1);
    border-radius: 8px;
    padding: 12px;
    background: rgba(255, 255, 255, 0.02);
    margin-top: 8px;
  }

  .helper-header {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin-bottom: 12px;
  }

  .helper-header h4 {
    margin: 0;
    color: #ffffff;
    font-size: 1rem;
  }

  .patterns-list {
    display: flex;
    flex-direction: column;
    gap: 8px;
    max-height: 300px;
    overflow-y: auto;
  }

  .pattern-item {
    border: 1px solid rgba(255, 255, 255, 0.1);
    border-radius: 6px;
    padding: 10px;
    cursor: pointer;
    transition: all 0.2s ease;
    background: rgba(255, 255, 255, 0.02);
  }

  .pattern-item:hover {
    background: rgba(255, 255, 255, 0.05);
    border-color: rgba(255, 255, 255, 0.2);
  }

  .pattern-item.selected {
    background: rgba(90, 160, 255, 0.1);
    border-color: #5aa0ff;
  }

  .pattern-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 6px;
  }

  .pattern-name {
    font-weight: 500;
    color: #ffffff;
    font-size: 0.9rem;
  }

  .pattern-pattern {
    background: rgba(0, 0, 0, 0.3);
    padding: 2px 6px;
    border-radius: 4px;
    font-family: var(--font-mono);
    font-size: 0.8rem;
    color: #5aa0ff;
  }

  .pattern-description {
    color: #ccc;
    font-size: 0.85rem;
    margin-bottom: 4px;
  }

  .pattern-example {
    color: #888;
    font-size: 0.8rem;
  }

  .pattern-example code {
    background: rgba(0, 0, 0, 0.3);
    padding: 1px 4px;
    border-radius: 3px;
    font-family: var(--font-mono);
    color: #ffd166;
  }

  .pattern-details {
    margin-top: 12px;
    padding: 12px;
    border: 1px solid rgba(90, 160, 255, 0.3);
    border-radius: 6px;
    background: rgba(90, 160, 255, 0.05);
  }

  .pattern-details h5 {
    margin: 0 0 8px 0;
    color: #5aa0ff;
    font-size: 0.9rem;
  }

  .pattern-details p {
    margin: 0 0 12px 0;
    color: #ccc;
    font-size: 0.85rem;
  }

  .pattern-actions {
    display: flex;
    gap: 8px;
  }

  .no-results {
    text-align: center;
    color: #888;
    font-style: italic;
    padding: 20px;
  }
</style>
