<script lang="ts">
  let showModal = $state(false);
</script>

{#if showModal}
  <div class="modal-overlay" onclick={() => showModal = false}>
    <div class="modal-content" onclick={(e) => e.stopPropagation()}>
      <div class="modal-header">
        <h2>Engagement Score Guide</h2>
        <button class="modal-close" onclick={() => showModal = false}>×</button>
      </div>
      <div class="modal-body">
        <div class="guide-section">
          <h3>How Engagement Scores Are Calculated</h3>
          <p>Engagement scores are calculated based on user activity patterns and consistency over time. Here's how the system works:</p>
        </div>

        <div class="guide-section">
          <h3>Score Components</h3>
          <div class="component-list">
            <div class="component-item">
              <strong>Messages per Day:</strong> Average daily message count across all channels
            </div>
            <div class="component-item">
              <strong>Voice Minutes per Day:</strong> Average daily voice channel time spent
            </div>
            <div class="component-item">
              <strong>Activity Types:</strong> Basic interactions, rich messages, reactions, and voice participation
            </div>
          </div>
        </div>

        <div class="guide-section">
          <h3>Active Day Definition</h3>
          <p>A day is considered "active" if the user meets <strong>either</strong> of these criteria:</p>
          <div class="criteria-list">
            <div class="criteria-item">
              <div class="criteria-content">
                <strong>Message Activity:</strong> Send at least <strong>5 messages</strong> in any channel
              </div>
            </div>
            <div class="criteria-item">
              <div class="criteria-content">
                <strong>Voice Activity:</strong> Spend at least <strong>10 minutes</strong> in voice channels
              </div>
            </div>
          </div>
          <p class="criteria-note">Meeting either threshold counts as an active day, which contributes to the consistency bonus in the engagement score calculation.</p>
        </div>

        <div class="guide-section">
          <h3>Score Ranges</h3>
          <div class="score-ranges">
            <div class="score-range high">
              <span class="score-label">High (80-100):</span>
              <span class="score-desc">Very active and consistent members</span>
            </div>
            <div class="score-range medium">
              <span class="score-label">Medium (50-79):</span>
              <span class="score-desc">Moderately active members</span>
            </div>
            <div class="score-range low">
              <span class="score-label">Low (20-49):</span>
              <span class="score-desc">Occasionally active members</span>
            </div>
            <div class="score-range inactive">
              <span class="score-label">Inactive (0-19):</span>
              <span class="score-desc">Rarely or never active</span>
            </div>
          </div>
        </div>

        <div class="guide-section">
          <h3>Activity Types & Weights</h3>
          <p>Different types of activities have different weights in the engagement calculation:</p>
          <div class="message-types">
            <div class="message-type">
              <div class="message-header">
                <strong>Basic Messages</strong>
                <span class="weight-badge">Weight: 0.2x</span>
              </div>
              <p>Messages with 50 characters or less - short replies, quick responses</p>
            </div>
            <div class="message-type">
              <div class="message-header">
                <strong>Regular Messages</strong>
                <span class="weight-badge">Weight: 1.0x</span>
              </div>
              <p>Messages with more than 50 characters - standard conversations</p>
            </div>
            <div class="message-type">
              <div class="message-header">
                <strong>Rich Messages</strong>
                <span class="weight-badge">Weight: 2.0x</span>
              </div>
              <p>Messages with embeds, attachments, or other rich content</p>
            </div>
            <div class="message-type">
              <div class="message-header">
                <strong>Voice (per minute, split)</strong>
                <span class="weight-badge">Configurable</span>
              </div>
              <p>
                Voice time is split into <strong>active</strong> (connected, not muted/deafened, not alone),
                <strong>muted/deafened</strong> (self or server mute/deafen; counts instead of “alone” when both apply),
                and <strong>alone</strong> (only human in the channel). Roster channels use the same three buckets with separate weights.
                Older data only has the legacy counter: it is scored as active voice. Charts after the update show the new breakdown.
              </p>
            </div>
            <div class="message-type">
              <div class="message-header">
                <strong>Reactions</strong>
                <span class="weight-badge">Weight: 0.3x</span>
              </div>
              <p>Emoji reactions to messages (both given and received)</p>
            </div>
          </div>
          <div class="weight-explanation">
            <p><strong>How weights work:</strong> Rich messages are weighted 2x more than regular messages, encouraging quality content. Regular messages are the baseline (1.0x), while voice time and reactions have lower weights but still contribute meaningfully.</p>
          </div>
        </div>

        <div class="guide-section">
          <h3>Recency Weighting</h3>
          <p>Recent activity is weighted more heavily using exponential decay:</p>
          <div class="recency-info">
            <div class="recency-example">
              <strong>Today's activity:</strong> 100% weight
            </div>
            <div class="recency-example">
              <strong>3 days ago:</strong> ~70% weight
            </div>
            <div class="recency-example">
              <strong>7 days ago:</strong> 50% weight
            </div>
            <div class="recency-example">
              <strong>14 days ago:</strong> 25% weight
            </div>
          </div>
          <p class="recency-note">This encourages consistent engagement over time rather than just high-volume bursts.</p>
        </div>

        <div class="guide-section">
          <h3>Anti-Spam Protection</h3>
          <p>The system prevents score inflation through diminishing returns:</p>
          <div class="spam-protection">
            <div class="protection-item">
              <strong>Message Cap:</strong> 100 messages per hour (0.3x multiplier after cap)
            </div>
            <div class="protection-item">
              <strong>Reaction Cap:</strong> 60 reactions per hour (0.4x multiplier after cap)
            </div>
          </div>
          <p class="spam-note">This ensures quality participation is rewarded over quantity spam.</p>
        </div>

        <div class="guide-section">
          <h3>Consistency & Quality Bonuses</h3>
          <div class="bonus-system">
            <div class="bonus-item">
              <div class="bonus-header">
                <strong>Consistency Bonus</strong>
              </div>
              <p>Up to +50% bonus for regular activity. 60% active days = +30% bonus, 100% active days = +50% bonus.</p>
            </div>
            <div class="bonus-item">
              <div class="bonus-header">
                <strong>Richness Bonus</strong>
              </div>
              <p>+20% bonus when 20% or more of your messages are rich content (links, attachments).</p>
            </div>
          </div>
        </div>

        <div class="guide-section">
          <h3>Complete Engagement Score Calculation (Pseudocode)</h3>
          <p>Here's the step-by-step algorithm used to calculate every user's engagement score.</p>
          
          <div class="calculation-steps">
            <div class="step">
              <h4>Step 1: Data Collection (30-day rolling window)</h4>
              <p>Collect all user activity into daily and hourly buckets:</p>
              <div class="pseudocode-block">
                <code>{`FOR each day in last 30 days:
  dailyBucket[date] = {
    basicMessages: count of messages ≤50 characters
    regularMessages: count of messages >50 characters  
    richMessages: count of messages with links/attachments
    reactions: count of emoji reactions given/received
    voiceMinutes: total minutes spent in voice channels
  }`}</code>
              </div>
            </div>

            <div class="step">
              <h4>Step 2: Apply Activity Weights</h4>
              <p>Each activity type has a specific weight multiplier (fixed values):</p>
              <div class="pseudocode-block">
                <code>{`WEIGHTS = {
  basicMessages: 0.2    // ≤50 characters
  regularMessages: 1.0  // >50 characters  
  richMessages: 2.0     // links/attachments
  reactions: 0.3        // emoji reactions
  voiceMinutes: 0.25    // per minute in VC
}`}</code>
              </div>
            </div>

            <div class="step">
              <h4>Step 3: Apply Recency Weighting</h4>
              <p>Recent activity gets higher weight using exponential decay (fixed 7-day half-life):</p>
              <div class="pseudocode-block">
                <code>{`FUNCTION calculateRecencyWeight(daysAgo):
  RETURN exp(-ln(2) * daysAgo / 7)
  
// Examples:
// Today (0 days): 100% weight
// 3 days ago: ~70% weight  
// 7 days ago: 50% weight
// 14 days ago: 25% weight`}</code>
              </div>
            </div>

            <div class="step">
              <h4>Step 4: Apply Diminishing Returns (Square Root Mode)</h4>
              <p>Prevents spam by applying square root to high-volume activities. This means the more you do of something, the less each additional action contributes to your score:</p>
              <div class="pseudocode-block">
                <code>{`FUNCTION calculateActivityPoints(count, weight, recencyWeight):
  rawPoints = count * weight * recencyWeight
  RETURN sqrt(max(0, rawPoints))
  
// Example: 100 messages with weight 1.0 = √100 = 10 points
// This prevents spam while rewarding high activity`}</code>
              </div>
            </div>

            <div class="step">
              <h4>Step 5: Calculate Daily Scores</h4>
              <p>Sum all activity points for each day:</p>
              <div class="pseudocode-block">
                <code>{`FUNCTION calculateDailyScore(day):
  basicPoints = calculateActivityPoints(day.basicMessages, 0.2, recencyWeight)
  regularPoints = calculateActivityPoints(day.regularMessages, 1.0, recencyWeight)
  richPoints = calculateActivityPoints(day.richMessages, 2.0, recencyWeight)
  reactionPoints = calculateActivityPoints(day.reactions, 0.3, recencyWeight)
  voicePoints = calculateActivityPoints(day.voiceMinutes, 0.25, recencyWeight)
  
  RETURN basicPoints + regularPoints + richPoints + reactionPoints + voicePoints`}</code>
              </div>
            </div>

            <div class="step">
              <h4>Step 6: Calculate Consistency Bonus</h4>
              <p>Reward users who are active regularly (fixed thresholds):</p>
              <div class="pseudocode-block">
                <code>{`FUNCTION calculateConsistencyBonus(dailyScores):
  activeDays = 0
  
  FOR each day in dailyScores:
    totalMessages = day.basicMessages + day.regularMessages + day.richMessages
    IF totalMessages >= 5 OR day.voiceMinutes >= 10:
      activeDays = activeDays + 1
  
  consistencyPercent = (activeDays / 30) * 100
  consistencyBonus = min(0.5, consistencyPercent / 100 * 0.5)
  
  // Examples:
  // 60% active days = +30% bonus
  // 100% active days = +50% bonus
  
  RETURN consistencyBonus`}</code>
              </div>
            </div>

            <div class="step">
              <h4>Step 7: Calculate Richness Bonus</h4>
              <p>Reward users who post quality content (fixed 20% threshold):</p>
              <div class="pseudocode-block">
                <code>{`FUNCTION calculateRichnessBonus(dailyScores):
  totalMessages = 0
  richMessages = 0
  
  FOR each day in dailyScores:
    totalMessages = totalMessages + day.basicMessages + day.regularMessages + day.richMessages
    richMessages = richMessages + day.richMessages
  
  richnessShare = richMessages / totalMessages
  
  IF richnessShare >= 0.2:
    RETURN 0.2  // +20% bonus
  ELSE:
    RETURN 0`}</code>
              </div>
            </div>

            <div class="step">
              <h4>Step 8: Apply All Bonuses</h4>
              <p>Combine base score with all bonuses:</p>
              <div class="pseudocode-block">
                <code>{`FUNCTION calculateFinalScore(dailyScores):
  baseScore = 0
  
  FOR each day in dailyScores:
    baseScore = baseScore + calculateDailyScore(day)
  
  consistencyBonus = calculateConsistencyBonus(dailyScores)
  richnessBonus = calculateRichnessBonus(dailyScores)
  
  finalScore = baseScore * (1 + consistencyBonus + richnessBonus)
  
  RETURN finalScore`}</code>
              </div>
            </div>

            <div class="step">
              <h4>Step 9: Normalize to 0-100 Scale</h4>
              <p>Convert raw score to final 0-100 engagement score:</p>
              <div class="pseudocode-block">
                <code>{`FUNCTION normalizeScore(finalScore, normalizationTarget):
  normalizedScore = min(100, (finalScore / normalizationTarget) * 100)
  RETURN normalizedScore
  
// normalizationTarget varies per guild (typically 150-200)
// Raw score of 150 = 100 engagement points`}</code>
              </div>
            </div>
          </div>
        </div>

        <div class="guide-section">
          <h3>Technical Implementation Details (Pseudocode)</h3>
          
          <div class="technical-content">
            <div class="algorithm-section">
              <h4>Data Collection & Bucketing</h4>
              <p>The system collects activity into two types of buckets over a 30-day rolling window:</p>
              <div class="pseudocode-block">
                <code>{`// Daily buckets store aggregated totals
dailyBuckets[date] = {
  basicMessages: integer
  regularMessages: integer
  richMessages: integer
  reactions: integer
  voiceMinutes: integer
}

// Hourly buckets store granular data for analysis
hourlyBuckets[dateTime] = {
  basicMessages: integer
  regularMessages: integer
  richMessages: integer
  reactions: integer
  voiceMinutes: integer
}`}</code>
              </div>
            </div>

            <div class="algorithm-section">
              <h4>Diminishing Returns (Square Root Mode)</h4>
              <p>Prevents spam by applying square root to high-volume activities. This means the more you do of something, the less each additional action contributes to your score:</p>
              <div class="pseudocode-block">
                <code>{`FUNCTION applyDiminishingReturns(count, weight, recencyWeight):
  rawPoints = count * weight * recencyWeight
  RETURN sqrt(max(0, rawPoints))
  
// Example: 100 messages with weight 1.0 = √100 = 10 points
// This prevents spam while rewarding high activity`}</code>
              </div>
            </div>

            <div class="algorithm-section">
              <h4>Score Normalization</h4>
              <div class="pseudocode-block">
                <code>{`FUNCTION normalizeToHundred(rawScore, target):
  normalizedScore = min(100, (rawScore / target) * 100)
  RETURN normalizedScore
  
// target varies per guild (typically 150-200)
// Raw score of 150 = 100 engagement points`}</code>
              </div>
            </div>

            <div class="algorithm-section">
              <h4>Key Configuration (Fixed Values)</h4>
              <div class="pseudocode-block">
                <code>{`CONSTANTS = {
  recencyHalfLife: 7,           // days
  diminishingReturnsMode: "sqrt", // square root only
  activeDayMessageThreshold: 5,   // messages
  activeDayVoiceThreshold: 10,    // minutes
  consistencyBonusMax: 0.5,       // +50%
  richnessThreshold: 0.2,         // 20%
  richnessBonus: 0.2,             // +20%
  
  weights: {
    basicMessages: 0.2,
    regularMessages: 1.0,
    richMessages: 2.0,
    reactions: 0.3,
    voiceMinutes: 0.25
  }
}`}</code>
              </div>
            </div>
          </div>
        </div>

        <div class="guide-section">
          <h3>Data Sources</h3>
          <p>The analytics system tracks:</p>
          <ul>
            <li><strong>Message Activity:</strong> Text messages, rich content, reactions</li>
            <li><strong>Voice Activity:</strong> Time spent in voice channels</li>
            <li><strong>Interaction Patterns:</strong> When and how often users are active</li>
            <li><strong>Consistency Metrics:</strong> Regularity of participation</li>
          </ul>
        </div>
      </div>
      <div class="modal-footer">
        <button class="modal-button primary" onclick={() => showModal = false}>
          Got it!
        </button>
      </div>
    </div>
  </div>
{/if}

<button class="score-guide-button" onclick={() => showModal = true}>
  Score Guide
</button>

<style>
  .score-guide-button {
    padding: 0.5rem 0.75rem;
    border-radius: 6px;
    text-decoration: none;
    font-weight: 500;
    font-size: 0.9rem;
    transition: all 0.2s ease;
    background: rgba(255, 255, 255, 0.05);
    border: 1px solid #ffcc4d;
    color: #ffcc4d;
    margin-top: 0;
    white-space: nowrap;
    cursor: pointer;
    font-family: inherit;
  }

  .score-guide-button:hover {
    background: rgba(255, 204, 77, 0.1);
    border-color: #ffcc4d;
    color: #ffcc4d;
  }

  /* Modal Styles */
  .modal-overlay {
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    background: rgba(0, 0, 0, 0.8);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 1000;
    padding: 2rem;
  }

  .modal-content {
    background: #2a2a2a;
    border: 1px solid rgba(255, 255, 255, 0.1);
    border-radius: 12px;
    max-width: 900px;
    width: 100%;
    max-height: 80vh;
    overflow-y: auto;
    box-shadow: 0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04);
  }

  .modal-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 1.5rem 2rem;
    border-bottom: 1px solid rgba(255, 255, 255, 0.1);
  }

  .modal-header h2 {
    color: #ffffff;
    font-size: 1.5rem;
    margin: 0;
  }

  .modal-close {
    background: none;
    border: none;
    color: #a1a1aa;
    font-size: 1.5rem;
    cursor: pointer;
    padding: 0;
    width: 2rem;
    height: 2rem;
    display: flex;
    align-items: center;
    justify-content: center;
    border-radius: 4px;
    transition: all 0.2s ease;
  }

  .modal-close:hover {
    background: rgba(255, 255, 255, 0.1);
    color: #ffffff;
  }

  .modal-body {
    padding: 2rem;
  }

  .guide-section {
    margin-bottom: 2rem;
  }

  .guide-section:last-child {
    margin-bottom: 0;
  }

  .guide-section h3 {
    color: #ffcc4d;
    font-size: 1.25rem;
    margin: 0 0 1rem 0;
  }

  .guide-section p {
    color: #d1d5db;
    line-height: 1.6;
    margin: 0 0 1rem 0;
  }

  .component-list {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
  }

  .component-item {
    color: #d1d5db;
    padding: 0.75rem;
    background: rgba(255, 255, 255, 0.05);
    border-radius: 6px;
    border-left: 3px solid #ffcc4d;
  }

  .criteria-list {
    display: flex;
    flex-direction: column;
    gap: 1rem;
    margin: 1rem 0;
  }

  .criteria-item {
    display: flex;
    align-items: flex-start;
    gap: 1rem;
    padding: 1rem;
    background: rgba(255, 255, 255, 0.03);
    border-radius: 8px;
    border: 1px solid rgba(255, 255, 255, 0.1);
  }

  .criteria-content {
    color: #d1d5db;
    line-height: 1.6;
  }

  .criteria-content strong {
    color: #ffffff;
  }

  .criteria-note {
    color: #a1a1aa;
    font-size: 0.9rem;
    font-style: italic;
    margin-top: 1rem;
    padding: 0.75rem;
    background: rgba(255, 204, 77, 0.1);
    border-radius: 6px;
    border-left: 3px solid #ffcc4d;
  }

  .message-types {
    display: flex;
    flex-direction: column;
    gap: 1rem;
    margin: 1rem 0;
  }

  .message-type {
    padding: 1rem;
    background: rgba(255, 255, 255, 0.03);
    border-radius: 8px;
    border: 1px solid rgba(255, 255, 255, 0.1);
  }

  .message-header {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    margin-bottom: 0.5rem;
  }

  .message-header strong {
    color: #ffffff;
    flex: 1;
  }

  .weight-badge {
    background: rgba(255, 204, 77, 0.2);
    color: #ffcc4d;
    padding: 0.25rem 0.5rem;
    border-radius: 4px;
    font-size: 0.8rem;
    font-weight: 600;
    border: 1px solid rgba(255, 204, 77, 0.3);
  }

  .message-type p {
    color: #a1a1aa;
    margin: 0;
    font-size: 0.9rem;
    line-height: 1.5;
  }

  .weight-explanation {
    margin-top: 1.5rem;
    padding: 1rem;
    background: rgba(59, 130, 246, 0.1);
    border-radius: 8px;
    border-left: 4px solid #3b82f6;
  }

  .weight-explanation p {
    color: #d1d5db;
    margin: 0;
    line-height: 1.6;
  }

  .weight-explanation strong {
    color: #ffffff;
  }

  .recency-info {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    margin: 1rem 0;
  }

  .recency-example {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 0.75rem;
    background: rgba(255, 255, 255, 0.03);
    border-radius: 6px;
    border-left: 3px solid #3b82f6;
  }

  .recency-example strong {
    color: #ffffff;
  }

  .recency-note {
    color: #a1a1aa;
    font-size: 0.9rem;
    font-style: italic;
    margin-top: 1rem;
    padding: 0.75rem;
    background: rgba(59, 130, 246, 0.1);
    border-radius: 6px;
    border-left: 3px solid #3b82f6;
  }

  .spam-protection {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
    margin: 1rem 0;
  }

  .protection-item {
    padding: 0.75rem;
    background: rgba(255, 255, 255, 0.03);
    border-radius: 6px;
    border-left: 3px solid #ef4444;
  }

  .protection-item strong {
    color: #ffffff;
  }

  .spam-note {
    color: #a1a1aa;
    font-size: 0.9rem;
    font-style: italic;
    margin-top: 1rem;
    padding: 0.75rem;
    background: rgba(239, 68, 68, 0.1);
    border-radius: 6px;
    border-left: 3px solid #ef4444;
  }

  .bonus-system {
    display: flex;
    flex-direction: column;
    gap: 1rem;
    margin: 1rem 0;
  }

  .bonus-item {
    padding: 1rem;
    background: rgba(255, 255, 255, 0.03);
    border-radius: 8px;
    border: 1px solid rgba(255, 255, 255, 0.1);
  }

  .bonus-header {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    margin-bottom: 0.5rem;
  }

  .bonus-header strong {
    color: #ffffff;
  }

  .bonus-item p {
    color: #d1d5db;
    margin: 0;
    line-height: 1.6;
  }

  .technical-content {
    display: flex;
    flex-direction: column;
    gap: 1.5rem;
  }

  .algorithm-section {
    padding: 1rem;
    background: rgba(255, 255, 255, 0.02);
    border-radius: 8px;
    border: 1px solid rgba(255, 255, 255, 0.05);
  }

  .algorithm-section h4 {
    color: #ffcc4d;
    font-size: 1.1rem;
    margin: 0 0 0.75rem 0;
  }

  .algorithm-section p {
    color: #d1d5db;
    margin: 0.5rem 0;
    line-height: 1.6;
  }

  .algorithm-section ul {
    color: #d1d5db;
    padding-left: 1.5rem;
    margin: 0.5rem 0;
  }

  .algorithm-section li {
    margin-bottom: 0.25rem;
    line-height: 1.5;
  }

  .code-block {
    background: rgba(0, 0, 0, 0.3);
    border: 1px solid rgba(255, 255, 255, 0.1);
    border-radius: 6px;
    padding: 1rem;
    margin: 0.75rem 0;
    font-family: var(--font-sans);
    overflow-x: auto;
  }

  .code-block code {
    color: #10b981;
    font-size: 0.9rem;
    line-height: 1.4;
    white-space: pre;
  }

  .algorithm-section code {
    background: rgba(16, 185, 129, 0.1);
    color: #10b981;
    padding: 0.2rem 0.4rem;
    border-radius: 3px;
    font-family: var(--font-sans);
    font-size: 0.85rem;
  }

  .calculation-steps {
    display: flex;
    flex-direction: column;
    gap: 2rem;
    margin: 1.5rem 0;
  }

  .step {
    padding: 1.5rem;
    background: rgba(255, 255, 255, 0.02);
    border-radius: 12px;
    border: 1px solid rgba(255, 255, 255, 0.05);
    border-left: 4px solid #ffcc4d;
  }

  .step h4 {
    color: #ffcc4d;
    font-size: 1.1rem;
    margin: 0 0 0.75rem 0;
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }

  .step p {
    color: #d1d5db;
    margin: 0 0 1rem 0;
    line-height: 1.6;
  }

  .step .code-block {
    margin: 1rem 0;
  }

  .pseudocode-block {
    background: rgba(0, 0, 0, 0.3);
    border: 1px solid rgba(255, 255, 255, 0.1);
    border-radius: 6px;
    padding: 1rem;
    margin: 0.75rem 0;
    font-family: var(--font-sans);
    overflow-x: auto;
  }

  .pseudocode-block code {
    color: #10b981;
    font-size: 0.9rem;
    line-height: 1.4;
    white-space: pre;
    display: block;
  }

  .score-ranges {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
  }

  .score-range {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 0.75rem;
    border-radius: 6px;
    border-left: 4px solid;
  }

  .score-range.high {
    background: rgba(16, 185, 129, 0.1);
    border-left-color: #10b981;
  }

  .score-range.medium {
    background: rgba(245, 158, 11, 0.1);
    border-left-color: #f59e0b;
  }

  .score-range.low {
    background: rgba(239, 68, 68, 0.1);
    border-left-color: #ef4444;
  }

  .score-range.inactive {
    background: rgba(107, 114, 128, 0.1);
    border-left-color: #6b7280;
  }

  .score-label {
    font-weight: 600;
    color: #ffffff;
  }

  .score-desc {
    color: #a1a1aa;
    font-size: 0.9rem;
  }

  .guide-section ul {
    color: #d1d5db;
    padding-left: 1.5rem;
    margin: 0;
  }

  .guide-section li {
    margin-bottom: 0.5rem;
    line-height: 1.6;
  }

  .modal-footer {
    padding: 1.5rem 2rem;
    border-top: 1px solid rgba(255, 255, 255, 0.1);
    display: flex;
    justify-content: flex-end;
  }

  .modal-button {
    padding: 0.75rem 1.5rem;
    border-radius: 6px;
    font-weight: 500;
    cursor: pointer;
    transition: all 0.2s ease;
    border: none;
    font-family: inherit;
  }

  .modal-button.primary {
    background: #ffcc4d;
    color: #070707;
  }

  .modal-button.primary:hover {
    background: #f4c430;
  }

  @media (max-width: 768px) {
    .modal-overlay {
      padding: 1rem;
    }

    .modal-content {
      max-height: 90vh;
    }

    .modal-header,
    .modal-body,
    .modal-footer {
      padding: 1rem;
    }

    .score-range {
      flex-direction: column;
      align-items: flex-start;
      gap: 0.5rem;
    }
  }
</style>
