import { crossfade } from 'svelte/transition';
import { quintOut } from 'svelte/easing';

export const [send, receive] = crossfade({
  duration: d => Math.max(200, Math.min(600, d * 0.5)),
  fallback(node, params) {
    return {
      duration: 300,
      easing: quintOut,
      css: t => `opacity: ${t}`
    };
  }
}); 