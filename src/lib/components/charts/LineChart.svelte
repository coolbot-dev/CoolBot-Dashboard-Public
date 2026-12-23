<script lang="ts">
  import Chart from './Chart.svelte';
  
  export let data: Record<string, any> = {};
  export let title: string = '';
  export let color: string = '#10b981';
  export let fill: boolean = false;
  export let showPoints: boolean = true;
  export let height: string = '300px';
  export let className: string = '';
  
  // Convert data object to Chart.js format
  $: chartData = {
    labels: Object.keys(data).sort((a, b) => {
      // For date strings, sort chronologically
      if (isNaN(Number(a)) && isNaN(Number(b))) {
        return new Date(a).getTime() - new Date(b).getTime();
      }
      // For numeric strings, sort numerically
      return Number(a) - Number(b);
    }),
    datasets: [{
      label: title,
      data: Object.keys(data).sort((a, b) => {
        if (isNaN(Number(a)) && isNaN(Number(b))) {
          return new Date(a).getTime() - new Date(b).getTime();
        }
        return Number(a) - Number(b);
      }).map(key => data[key]),
      borderColor: color,
      backgroundColor: fill ? `${color}20` : 'transparent',
      borderWidth: 2,
      fill: fill,
      pointRadius: showPoints ? 4 : 0,
      pointHoverRadius: showPoints ? 6 : 0,
      pointBackgroundColor: color,
      pointBorderColor: color,
      tension: 0.1
    }]
  };
  
  $: chartOptions = {
    plugins: {
      legend: {
        display: !!title
      }
    },
    scales: {
      y: {
        beginAtZero: true,
        grid: {
          color: 'rgba(255, 255, 255, 0.1)'
        }
      },
      x: {
        grid: {
          color: 'rgba(255, 255, 255, 0.1)'
        }
      }
    }
  };
</script>

<Chart 
  type="line" 
  data={chartData} 
  options={chartOptions} 
  {height} 
  {className}
/>
