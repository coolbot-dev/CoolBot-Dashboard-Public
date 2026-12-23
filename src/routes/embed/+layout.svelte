<script lang="ts">
  /**
   * Minimal layout for public KB embed pages (iframe). No auth, light CoolBot branding.
   * Theme comes from the path: /embed/[theme]/kb/... (theme = light|dark|grey|classic|league).
   * We read it from the URL because parent layouts don't receive child layout data in SvelteKit.
   */
  import "../../app.css";
  import { page } from "$app/state";

  const EMBED_THEMES = ["light", "dark", "grey", "classic", "league"] as const;
  type EmbedThemeName = (typeof EMBED_THEMES)[number];

  let { children } = $props();
  const themeFromPath = $derived.by(() => {
    const match = page.url.pathname.match(/^\/embed\/([^/]+)\//);
    const segment = match ? match[1].toLowerCase() : "";
    return EMBED_THEMES.includes(segment as EmbedThemeName) ? (segment as EmbedThemeName) : "light";
  });
</script>

<div class="embed-root {themeFromPath}">
  <main class="embed-main">
    {#if children}{@render children()}{/if}
  </main>
</div>

<style>
  /* Embed is theme-self-contained so ?theme=light|dark works even when document has .dark from dashboard */
  .embed-root {
    --radius: 0.5rem;
    --background: 0 0% 100%;
    --foreground: 240 10% 3.9%;
    --card: 0 0% 100%;
    --card-foreground: 240 10% 3.9%;
    --popover: 0 0% 100%;
    --popover-foreground: 240 10% 3.9%;
    --primary: 240 5.9% 10%;
    --primary-foreground: 0 0% 98%;
    --secondary: 240 4.8% 95.9%;
    --secondary-foreground: 240 5.9% 10%;
    --muted: 240 4.8% 95.9%;
    --muted-foreground: 240 3.8% 46.1%;
    --accent: 240 4.8% 95.9%;
    --accent-foreground: 240 5.9% 10%;
    --border: 240 5.9% 90%;
    --input: 240 5.9% 90%;
    --ring: 240 5.9% 10%;
    --destructive: 0 84.2% 60.2%;
    --destructive-foreground: 0 0% 98%;
    height: 100vh;
    min-height: 100vh;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    background: hsl(var(--background));
    color: hsl(var(--foreground));
    font-family: var(--font-sans);
  }
  .embed-root.light {
    --background: 0 0% 89.4%;
    --foreground: 240 10% 3.9%;
    --card: 0 0% 92%;
    --card-foreground: 240 10% 3.9%;
    --popover: 0 0% 92%;
    --popover-foreground: 240 10% 3.9%;
    --primary: 240 5.9% 10%;
    --primary-foreground: 0 0% 98%;
    --secondary: 0 0% 86%;
    --secondary-foreground: 240 5.9% 10%;
    --muted: 0 0% 86%;
    --muted-foreground: 240 3.8% 46.1%;
    --accent: 0 0% 86%;
    --accent-foreground: 240 5.9% 10%;
    --border: 0 0% 83%;
    --input: 0 0% 83%;
    --ring: 240 5.9% 10%;
    --destructive: 0 84.2% 60.2%;
    --destructive-foreground: 0 0% 98%;
    background: hsl(var(--background));
    color: hsl(var(--foreground));
  }
  .embed-root.dark {
    --background: 0 0% 0%;
    --foreground: 0 0% 98%;
    --card: 0 0% 7.8%;
    --card-foreground: 0 0% 98%;
    --popover: 0 0% 7.8%;
    --popover-foreground: 0 0% 98%;
    --primary: 0 0% 85%;
    --primary-foreground: 0 0% 9%;
    --secondary: 0 0% 14.9%;
    --secondary-foreground: 0 0% 98%;
    --muted: 0 0% 14.9%;
    --muted-foreground: 0 0% 63.9%;
    --accent: 0 0% 14.9%;
    --accent-foreground: 0 0% 98%;
    --border: 0 0% 14.9%;
    --input: 0 0% 14.9%;
    --ring: 0 0% 83.1%;
    --destructive: 0 62.8% 30.6%;
    --destructive-foreground: 0 0% 98%;
    background: hsl(var(--background));
    color: hsl(var(--foreground));
  }
  .embed-root.grey {
    --background: 0 0% 20%;
    --foreground: 0 0% 95%;
    --card: 0 0% 25%;
    --card-foreground: 0 0% 95%;
    --popover: 0 0% 25%;
    --popover-foreground: 0 0% 95%;
    --primary: 0 0% 40%;
    --primary-foreground: 0 0% 98%;
    --secondary: 0 0% 30%;
    --secondary-foreground: 0 0% 95%;
    --muted: 0 0% 30%;
    --muted-foreground: 0 0% 70%;
    --accent: 0 0% 30%;
    --accent-foreground: 0 0% 95%;
    --border: 0 0% 35%;
    --input: 0 0% 35%;
    --ring: 0 0% 60%;
    --destructive: 0 62.8% 50%;
    --destructive-foreground: 0 0% 98%;
    background: hsl(var(--background));
    color: hsl(var(--foreground));
  }
  .embed-root.classic {
    --background: 0 0% 15%;
    --foreground: 0 0% 90%;
    --card: 0 0% 20%;
    --card-foreground: 0 0% 90%;
    --popover: 0 0% 20%;
    --popover-foreground: 0 0% 90%;
    --primary: 0 0% 40%;
    --primary-foreground: 0 0% 98%;
    --secondary: 0 0% 25%;
    --secondary-foreground: 0 0% 90%;
    --muted: 0 0% 25%;
    --muted-foreground: 0 0% 65%;
    --accent: 50 100% 60%;
    --accent-foreground: 0 0% 10%;
    --border: 0 0% 30%;
    --input: 0 0% 30%;
    --ring: 50 100% 60%;
    --destructive: 0 84.2% 60.2%;
    --destructive-foreground: 0 0% 98%;
    background: hsl(var(--background));
    color: hsl(var(--foreground));
  }
  .embed-root.league {
    --background: 226 44% 7%;
    --foreground: 0 0% 100%;
    --card: 221 32% 15%;
    --card-foreground: 0 0% 100%;
    --popover: 221 32% 15%;
    --popover-foreground: 0 0% 100%;
    --primary: 46 65% 52%;
    --primary-foreground: 226 44% 7%;
    --secondary: 226 33% 12%;
    --secondary-foreground: 0 0% 100%;
    --muted: 221 32% 18%;
    --muted-foreground: 215 31% 78%;
    --accent: 221 32% 22%;
    --accent-foreground: 0 0% 100%;
    --border: 221 28% 22%;
    --input: 221 28% 22%;
    --ring: 46 65% 52%;
    --destructive: 0 62.8% 50%;
    --destructive-foreground: 0 0% 98%;
    background: hsl(var(--background));
    color: hsl(var(--foreground));
  }

  /* League embed: header link gold, × white, subtext muted (from parent that owns .embed-root.league) */
  .embed-root.league :global(.embed-header .embed-brand) {
    color: hsl(46 72% 58%) !important;
  }
  .embed-root.league :global(.embed-header .embed-brand-sep) {
    color: hsl(0 0% 100%) !important;
  }
  .embed-root.league :global(.embed-header .embed-brand-sub) {
    color: hsl(0 0% 85%) !important;
  }
  .embed-root.league :global(.embed-header .embed-brand:hover) {
    color: hsl(46 85% 65%) !important;
  }
  .embed-root.league :global(.embed-header .embed-brand:hover .embed-brand-sep) {
    color: hsl(0 0% 100%) !important;
  }

  .embed-main {
    flex: 1;
    min-height: 0;
    overflow: auto;
    display: flex;
    flex-direction: column;
  }
</style>
