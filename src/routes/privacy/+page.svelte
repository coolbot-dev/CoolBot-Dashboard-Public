<script lang="ts">
  import { page } from '$app/state';
  import { DEFAULT_BRAND_NAME, DEFAULT_SITE_URL } from '$lib/config/brandConstants';

  const site = $derived(page.data.site);
  const brandName = $derived(site?.brandName ?? DEFAULT_BRAND_NAME);
  const brandDomain = $derived(site?.brandDomain ?? new URL(DEFAULT_SITE_URL).host);
</script>

<div>
  <h1>Privacy Policy for {brandName}</h1>
  <p>This privacy policy applies to {brandDomain} and its associated Discord bot service.</p>
  <p>Last updated on December 22, 2026</p>

  <h2>Information We Collect</h2>
  <ul>
    <li>Discord username, user ID, and server roles</li>
    <li>Voice channel activity, presence and reactions</li>
    <li>Message text, edit history, deletion status and attachment details</li>
    <li>Server information and member activity logs</li>
    <li>Usage statistics and performance data</li>
  </ul>

  <p>
    The bot keeps a copy of messages in channels it can read, even when moderation logs
    or analytics reports are disabled. When it connects to a server, it can retrieve up to
    1,000 recent messages per accessible text channel for moderation and analytics.
  </p>

  <h2>How We Use Your Information</h2>
  <ul>
    <li>To provide bot features and server management tools</li>
    <li>To analyze usage and improve our services</li>
    <li>To ensure security and prevent abuse</li>
    <li>To communicate important updates</li>
  </ul>

  <h2>Data Sharing</h2>
  <p>
    When server administrators enable AI indexing, the bot sends eligible messages from
    selected channels to OpenRouter for processing. This can include messages in private
    threads under those channels. The bot stores message text and a numerical representation
    of it in a separate search index to find relevant context for AI replies.
  </p>
  <ul>
    <li>Server administrators with the required permissions can review moderation records.</li>
    <li>We may share aggregated, anonymized statistics or disclose information as required by law.</li>
  </ul>

  <h2>Your Rights</h2>
  <ul>
    <li>Request access to or deletion of your personal data through support</li>
    <li>Opt-out of specific features</li>
  </ul>

  <h2>Data Retention</h2>
  <ul>
    <li>Deleting a message on Discord marks the stored copy as deleted. Its text and earlier
      versions can remain until MongoDB automatically removes the record under the server's
      configured expiration policy.</li>
    <li>The message expiration policy does not cover the separate AI search index.</li>
    <li>We may retain aggregated analytics indefinitely.</li>
  </ul>

  <h2>Children's Privacy</h2>
  <p>Our service is not intended for children under 13. We do not knowingly collect data from children under 13.</p>

  <h2>Contact</h2>
  <p>Questions about this privacy policy? Join our Discord server or create a support ticket.</p>
</div>
