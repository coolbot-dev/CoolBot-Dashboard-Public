<script lang="ts">
  import { onMount, onDestroy } from 'svelte';
  
  let resizeObserver: ResizeObserver | null = null;
  import { Chart, registerables } from 'chart.js';
  
  // Register all Chart.js components
  Chart.register(...registerables);
  
  interface Props {
    type?: string;
    data?: any;
    options?: any;
    width?: string;
    height?: string;
    className?: string;
  }

  let { 
    type = 'line',
    data = {},
    options = {},
    width = '100%',
    height = '400px',
    className = ''
  }: Props = $props();
  
  let canvas: HTMLCanvasElement;
  let chart: Chart | null = null;
  let chartContainer: HTMLDivElement;
  let containerWidth = $state(0);
  
  // Default options for consistent theming
  // Helper to get computed CSS variable value
  function getComputedCSSVar(varName: string): string {
    if (typeof window === 'undefined') return '0 0% 98%';
    const root = document.documentElement;
    const value = getComputedStyle(root).getPropertyValue(varName).trim();
    return value || '0 0% 98%';
  }

  // Get theme colors - computed at component level
  let foregroundColor = $derived(() => {
    if (typeof window === 'undefined') return 'hsl(0, 0%, 98%)';
    const value = getComputedCSSVar('--foreground');
    return `hsl(${value})`;
  });

  let mutedForegroundColor = $derived(() => {
    if (typeof window === 'undefined') return 'hsl(0, 0%, 63.9%)';
    const value = getComputedCSSVar('--muted-foreground');
    return `hsl(${value})`;
  });

  const defaultOptions = $derived.by(() => ({
    responsive: true,
    maintainAspectRatio: false,
    interaction: {
      intersect: false,
      mode: 'index'
    },
    plugins: {
      legend: {
        display: true,
        position: 'top' as const,
        labels: {
          color: foregroundColor,
          font: {
            family: 'Inter, system-ui, sans-serif',
            size: 12
          }
        }
      },
      tooltip: {
        backgroundColor: 'rgba(0, 0, 0, 0.8)',
        titleColor: '#ffffff',
        bodyColor: '#f3f4f6',
        borderColor: 'rgba(255, 255, 255, 0.1)',
        borderWidth: 1,
        cornerRadius: 6,
        displayColors: true
      }
    },
    scales: {
      x: {
        grid: {
          color: 'rgba(255, 255, 255, 0.1)',
          drawBorder: false
        },
        ticks: {
          color: foregroundColor,
          font: {
            family: 'Inter, system-ui, sans-serif',
            size: 11
          }
        },
        title: {
          color: foregroundColor
        }
      },
      y: {
        grid: {
          color: 'rgba(255, 255, 255, 0.1)',
          drawBorder: false
        },
        ticks: {
          color: foregroundColor,
          font: {
            family: 'Inter, system-ui, sans-serif',
            size: 11
          }
        },
        title: {
          color: foregroundColor
        }
      }
    },
    elements: {
      point: {
        radius: 4,
        hoverRadius: 6
      },
      line: {
        tension: 0.1
      }
    }
  }));
  
  // Helper to convert CSS variable strings to computed colors
  function resolveColor(color: any): string {
    if (typeof color !== 'string') return color;
    if (color.startsWith('hsl(var(--')) {
      // Extract variable name
      const match = color.match(/hsl\(var\(--([^)]+)\)\)/);
      if (match) {
        const varName = match[1];
        const value = getComputedCSSVar(`--${varName}`);
        return `hsl(${value})`;
      }
    }
    return color;
  }

  // Merge user options with defaults, resolving CSS variables
  const mergedOptions = $derived.by(() => {
    const defaults = defaultOptions;
    const merged = {
      ...defaults,
      ...options,
      plugins: {
        ...defaults.plugins,
        ...options.plugins,
        legend: {
          ...defaults.plugins.legend,
          ...options.plugins?.legend,
          labels: {
            ...defaults.plugins.legend.labels,
            ...options.plugins?.legend?.labels,
            color: resolveColor(options.plugins?.legend?.labels?.color || defaults.plugins.legend.labels.color)
          }
        }
      },
      scales: {
        ...defaults.scales,
        ...options.scales,
        x: {
          ...defaults.scales.x,
          ...options.scales?.x,
          ticks: {
            ...defaults.scales.x.ticks,
            ...options.scales?.x?.ticks,
            color: typeof options.scales?.x?.ticks?.color === 'function' 
              ? (context: any) => {
                  // Call the user's function to get the color
                  const userColor = options.scales.x.ticks.color(context);
                  // If it's a CSS variable, resolve it; otherwise return as-is
                  return resolveColor(userColor);
                }
              : resolveColor(options.scales?.x?.ticks?.color || defaults.scales.x.ticks.color)
          },
          title: {
            ...defaults.scales.x.title,
            ...options.scales?.x?.title,
            color: resolveColor(options.scales?.x?.title?.color || defaults.scales.x.title.color)
          }
        },
        y: {
          ...defaults.scales.y,
          ...options.scales?.y,
          ticks: {
            ...defaults.scales.y.ticks,
            ...options.scales?.y?.ticks,
            color: resolveColor(options.scales?.y?.ticks?.color || defaults.scales.y.ticks.color)
          },
          title: {
            ...defaults.scales.y.title,
            ...options.scales?.y?.title,
            color: resolveColor(options.scales?.y?.title?.color || defaults.scales.y.title.color)
          }
        },
        ...(options.scales?.y1 ? {
          y1: {
            ...options.scales.y1,
            ticks: options.scales.y1.ticks ? {
              ...options.scales.y1.ticks,
              color: typeof options.scales.y1.ticks.color === 'function'
                ? options.scales.y1.ticks.color
                : resolveColor(options.scales.y1.ticks.color)
            } : undefined,
            title: options.scales.y1.title ? {
              ...options.scales.y1.title,
              color: resolveColor(options.scales.y1.title.color)
            } : undefined
          }
        } : {})
      }
    };
    return merged;
  });
  
  function updateContainerWidth() {
    if (!chartContainer || typeof window === 'undefined') return;
    
    // NO FIXED WIDTHS - just get the actual container width dynamically
    // The container is set to 100%, so offsetWidth will be the actual available width
    containerWidth = chartContainer.offsetWidth || 0;
    
    // Ensure minimum width
    if (containerWidth < 100) {
      containerWidth = 100;
    }
  }

  function createChart() {
    if (!canvas || !data || !chartContainer || typeof window === 'undefined') return;
    
    // Destroy existing chart
    if (chart) {
      chart.destroy();
      chart = null;
    }
    
    // Set container to 100% - NO FIXED WIDTHS
    chartContainer.style.setProperty('width', '100%', 'important');
    chartContainer.style.setProperty('max-width', '100%', 'important');
    chartContainer.style.setProperty('box-sizing', 'border-box', 'important');
    chartContainer.style.setProperty('overflow', 'hidden', 'important');
    
    // Wait for layout to settle, then get actual width
    requestAnimationFrame(() => {
      if (!chartContainer || !canvas) return;
      
      // Get the actual available width from the container (after it's set to 100%)
      const actualWidth = chartContainer.offsetWidth;
      
      if (actualWidth <= 0) {
        // Retry if not ready
        setTimeout(() => createChart(), 10);
        return;
      }
      
      // Set canvas CSS to 100% - NO FIXED PIXEL WIDTHS
      const heightValue = parseInt(height) || 400;
      canvas.style.setProperty('width', '100%', 'important');
      canvas.style.setProperty('max-width', '100%', 'important');
      canvas.style.setProperty('box-sizing', 'border-box', 'important');
      canvas.style.setProperty('display', 'block', 'important');
      canvas.style.setProperty('min-width', '0', 'important');
      
      // Set canvas internal dimensions - Chart.js needs pixel width, but we measure from container
      // Wait one more frame to ensure container is fully laid out
      requestAnimationFrame(() => {
        if (!chartContainer || !canvas) return;
        const finalWidth = chartContainer.offsetWidth;
        if (finalWidth > 0) {
          canvas.width = finalWidth;
          canvas.height = heightValue;
          containerWidth = finalWidth;
          
          // Create chart - Chart.js will use canvas.width/height
          chart = new Chart(canvas, {
            type: type as any,
            data: data,
            options: {
              ...mergedOptions,
              responsive: false, // Disable responsive to prevent Chart.js from resizing
              maintainAspectRatio: false,
              devicePixelRatio: 1 // Prevent high DPI scaling
            }
          });
          
          // Update after creation to ensure dimensions are correct
          requestAnimationFrame(() => {
            if (chart && canvas && chartContainer) {
              const currentWidth = chartContainer.offsetWidth;
              if (currentWidth > 0 && currentWidth !== canvas.width) {
                canvas.width = currentWidth;
                containerWidth = currentWidth;
                chart.update('none');
              }
            }
          });
        }
      });
      
      return; // Exit early, chart creation happens in requestAnimationFrame
      
      // Update containerWidth to match actual width
      containerWidth = actualWidth;
      
      // Create chart - Chart.js will use canvas.width/height
      chart = new Chart(canvas, {
        type: type as any,
        data: data,
        options: {
          ...mergedOptions,
          responsive: false, // Disable responsive to prevent Chart.js from resizing
          maintainAspectRatio: false,
          devicePixelRatio: 1 // Prevent high DPI scaling
        }
      });
      
      // Update after creation to ensure dimensions are correct
      requestAnimationFrame(() => {
        if (chart && canvas && chartContainer) {
          const currentWidth = chartContainer.offsetWidth;
          if (currentWidth > 0 && currentWidth !== canvas.width) {
            canvas.style.setProperty('width', `${currentWidth}px`, 'important');
            canvas.width = currentWidth;
            containerWidth = currentWidth;
            chart.update('none');
          }
        }
      });
    });
  }
  
  function updateChart() {
    if (!chart || !data) return;
    
    chart.data = data;
    // Update options with current theme colors
    const opts = mergedOptions;
    if (chart.options) {
      // Update legend colors
      if (chart.options.plugins?.legend?.labels) {
        chart.options.plugins.legend.labels.color = opts.plugins?.legend?.labels?.color;
      }
      // Update axis colors
      if (chart.options.scales?.x?.ticks) {
        chart.options.scales.x.ticks.color = opts.scales?.x?.ticks?.color;
      }
      if (chart.options.scales?.x && 'title' in chart.options.scales.x) {
        (chart.options.scales.x as any).title = { ...(chart.options.scales.x as any).title, color: opts.scales?.x?.title?.color };
      }
      if (chart.options.scales?.y?.ticks) {
        chart.options.scales.y.ticks.color = opts.scales?.y?.ticks?.color;
      }
      if (chart.options.scales?.y && 'title' in chart.options.scales.y) {
        (chart.options.scales.y as any).title = { ...(chart.options.scales.y as any).title, color: opts.scales?.y?.title?.color };
      }
      if (chart.options.scales?.y1?.ticks) {
        chart.options.scales.y1.ticks.color = opts.scales?.y1?.ticks?.color;
      }
      if (chart.options.scales?.y1 && 'title' in chart.options.scales.y1) {
        (chart.options.scales.y1 as any).title = { ...(chart.options.scales.y1 as any).title, color: opts.scales?.y1?.title?.color };
      }
    }
    chart.update('active');
  }
  
  function resizeChart() {
    if (chart && chartContainer && canvas && typeof window !== 'undefined') {
      // NO FIXED WIDTHS - container is always 100%
      chartContainer.style.setProperty('width', '100%', 'important');
      chartContainer.style.setProperty('max-width', '100%', 'important');
      
      // Canvas CSS is always 100% - NO FIXED PIXEL WIDTHS
      canvas.style.setProperty('width', '100%', 'important');
      canvas.style.setProperty('max-width', '100%', 'important');
      
      // Get the actual available width from the container (it's 100% of parent)
      const actualWidth = chartContainer.offsetWidth;
      
      if (actualWidth <= 0) return;
      
      // Only set canvas internal width (required for Chart.js) - this is measured, not fixed
      const currentHeight = canvas.height;
      canvas.width = actualWidth;
      canvas.height = currentHeight;
      
      // Update containerWidth
      containerWidth = actualWidth;
      
      // Update chart
      chart.update('none');
      
      // Double-check after update - ensure canvas didn't expand beyond container
      requestAnimationFrame(() => {
        if (chart && canvas && chartContainer) {
          const currentContainerWidth = chartContainer.offsetWidth;
          if (currentContainerWidth > 0 && canvas.width !== currentContainerWidth) {
            // Only update internal canvas.width, CSS stays at 100%
            canvas.width = currentContainerWidth;
            containerWidth = currentContainerWidth;
            chart.update('none');
          }
        }
      });
    }
  }
  
  onMount(() => {
    // Wait for container to be properly sized and DOM to be ready
    const initChart = () => {
      if (!chartContainer || !canvas) {
        setTimeout(initChart, 10);
        return;
      }
      
      // Ensure container is visible and measured
      updateContainerWidth();
      
      // Create chart with locked dimensions
      createChart();
      
      // Add resize observer to handle container size changes - make it fully reactive
      if (typeof ResizeObserver !== 'undefined' && chartContainer) {
        resizeObserver = new ResizeObserver((entries) => {
          // Recalculate width on any size change
          updateContainerWidth();
          resizeChart();
        });
        resizeObserver.observe(chartContainer);
        
        // Also observe parent containers for width changes (sidebar, page container, etc.)
        let parent = chartContainer.parentElement;
        while (parent && parent !== document.body) {
          resizeObserver.observe(parent);
          parent = parent.parentElement;
        }
        
        // Observe the main element (Sidebar.Inset) for sidebar changes
        const mainElement = document.querySelector('main');
        if (mainElement) {
          resizeObserver.observe(mainElement);
        }
      }
      
      // Also listen to window resize - make it fully reactive
      // (cleanup is handled in onDestroy below)
    };
    
    // Use requestAnimationFrame to ensure DOM is ready
    if (typeof requestAnimationFrame !== 'undefined') {
      requestAnimationFrame(() => {
        setTimeout(initChart, 0);
      });
    } else {
      setTimeout(initChart, 0);
    }
  });
  
  // Use $effect to watch for data/options changes (but NOT width - that's handled by ResizeObserver)
  $effect(() => {
    // Access mergedOptions to create reactive dependency
    const opts = mergedOptions;
    if (chart) {
      updateChart();
      // Don't call resizeChart here - it causes infinite loops
      // ResizeObserver will handle width changes
    } else if (canvas && data && chartContainer) {
      createChart();
    }
  });
  
  // Store resize handler for cleanup
  let resizeHandler: (() => void) | null = null;
  
  onMount(() => {
    // Wait for container to be properly sized and DOM to be ready
    const initChart = () => {
      if (!chartContainer || !canvas) {
        setTimeout(initChart, 10);
        return;
      }
      
      // Ensure container is visible and measured
      updateContainerWidth();
      
      // Create chart with locked dimensions
      createChart();
      
      // Add resize observer to handle container size changes - make it fully reactive
      if (typeof ResizeObserver !== 'undefined' && chartContainer) {
        resizeObserver = new ResizeObserver((entries) => {
          // Recalculate width on any size change
          updateContainerWidth();
          resizeChart();
        });
        resizeObserver.observe(chartContainer);
        
        // Also observe parent containers for width changes (sidebar, page container, etc.)
        let parent = chartContainer.parentElement;
        while (parent && parent !== document.body) {
          resizeObserver.observe(parent);
          parent = parent.parentElement;
        }
        
        // Observe the main element (Sidebar.Inset) for sidebar changes
        const mainElement = document.querySelector('main');
        if (mainElement) {
          resizeObserver.observe(mainElement);
        }
      }
      
      // Also listen to window resize - make it fully reactive
      if (typeof window !== 'undefined') {
        resizeHandler = () => {
          updateContainerWidth();
          resizeChart();
        };
        window.addEventListener('resize', resizeHandler);
      }
    };
    
    // Use requestAnimationFrame to ensure DOM is ready
    if (typeof requestAnimationFrame !== 'undefined') {
      requestAnimationFrame(() => {
        setTimeout(initChart, 0);
      });
    } else {
      setTimeout(initChart, 0);
    }
  });
  
  onDestroy(() => {
    if (chart) {
      chart.destroy();
      chart = null;
    }
    if (resizeObserver) {
      resizeObserver.disconnect();
      resizeObserver = null;
    }
    if (typeof window !== 'undefined' && resizeHandler) {
      window.removeEventListener('resize', resizeHandler);
      resizeHandler = null;
    }
  });
  
  // Expose chart instance for external access
  export { chart };
</script>

  <div class="chart-container {className}" bind:this={chartContainer} style="width: 100%; height: {height}; max-width: 100%; overflow: hidden; box-sizing: border-box; min-width: 0; flex-shrink: 1;">
    <canvas bind:this={canvas} style="display: block; box-sizing: border-box; max-width: 100%; width: 100%;"></canvas>
  </div>

<style>
  .chart-container {
    position: relative;
    box-sizing: border-box;
    overflow: hidden !important;
    contain: layout size;
    width: 100% !important;
    max-width: 100% !important;
    min-width: 0 !important;
    flex-shrink: 1 !important;
  }
  
  canvas {
    box-sizing: border-box;
    display: block;
    max-width: 100% !important;
    width: 100% !important;
    height: 100%;
    min-width: 0 !important;
  }
</style>
