<script lang="ts">
  import Chart from './Chart.svelte';
  
  export let data: Record<string, any> = {};
  export let title: string = '';
  export let colors: string[] = [
    '#10b981', // Green - Messages
    '#f59e0b', // Orange - Reactions  
    '#ef4444', // Red - Mentions
    '#8b5cf6', // Purple - File Uploads
    '#06b6d4', // Cyan - Link Shares
    '#ec4899', // Pink - Voice Joins
    '#84cc16', // Lime - Voice Leaves
    '#f97316', // Orange-500 - Additional
    '#6366f1', // Indigo - Additional
    '#14b8a6', // Teal - Additional
    '#a855f7', // Purple-500 - Additional
    '#eab308'  // Yellow - Additional
  ];
  export let height: string = '300px';
  export let className: string = '';
  
  // Convert data object to Chart.js format
  $: chartData = {
    labels: Object.keys(data),
    datasets: [{
      label: title,
      data: Object.values(data),
      backgroundColor: colors.slice(0, Object.keys(data).length),
      borderColor: colors.slice(0, Object.keys(data).length).map(color => color + '80'),
      borderWidth: 2
    }]
  };
  
  $: chartOptions = {
    plugins: {
      legend: {
        display: true,
        position: 'right' as const
      }
    },
    cutout: '60%',
    maintainAspectRatio: false,
    scales: {
      x: {
        display: false
      },
      y: {
        display: false
      }
    }
  };
</script>

<Chart 
  type="doughnut" 
  data={chartData} 
  options={chartOptions} 
  {height} 
  {className}
/>
