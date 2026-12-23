<script lang="ts">
  import { page } from '$app/state';
  import { DEFAULT_BRAND_NAME, DEFAULT_SITE_URL } from '$lib/config/brandConstants';

  const site = $derived(page.data.site);
  const brandName = $derived(site?.brandName ?? DEFAULT_BRAND_NAME);
  const brandDomain = $derived(site?.brandDomain ?? new URL(DEFAULT_SITE_URL).host);
</script>

<div>
  <h1>Terms of Service for {brandName}</h1>
  <p>These terms apply to {brandDomain} and its associated Discord bot service.</p>
  <p>Last updated: September 13, 2025</p>

  <h2>Acceptance of Terms</h2>
  <p>By using {brandDomain} or inviting our Discord bot, you agree to these terms.</p>

  <h2>Service Description</h2>
  <p>We provide a Discord bot with features including voice management, moderation, logging, and server management tools.</p>

  <h2>User Obligations</h2>
  <ul>
    <li>Maintain the security of your Discord account</li>
    <li>Use the service in compliance with Discord's terms</li>
    <li>Not transmit harmful or illegal content</li>
    <li>Respect server rules and other users</li>
  </ul>

  <h2>Prohibited Uses</h2>
  <p>You may not use the service for:</p>
  <ul>
    <li>Illegal activities or violating laws</li>
    <li>Harassing or threatening others</li>
    <li>Distributing malware or harmful content</li>
    <li>Attempting to breach our systems</li>
    <li>Spamming or excessive usage</li>
  </ul>

  <h2>Intellectual Property</h2>
  <p>The service and its content are owned by {brandDomain}. You may not copy, modify, or distribute our intellectual property.</p>

  <h2>Privacy</h2>
  <p>Your privacy is governed by our <a href="/privacy">Privacy Policy</a>, which is incorporated into these terms.</p>

  <h2>Disclaimer</h2>
  <p>The service is provided "as is" without warranties. We are not liable for any damages arising from your use of the service.</p>

  <h2>Termination</h2>
  <p>We may terminate or suspend your access to the service at any time for violations of these terms.</p>

  <h2>Changes to Terms</h2>
  <p>We may update these terms at any time. Continued use of the service constitutes acceptance of the updated terms.</p>

  <h2>Contact</h2>
  <p>Questions about these terms? Join our Discord server or create a support ticket.</p>
</div>
