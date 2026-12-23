<script lang="ts">
  import Chart from './Chart.svelte';
  
  export let data: Record<string, any> = {};
  export let title: string = '';
  export let color: string = '#8b5cf6';
  export let height: string = '300px';
  export let className: string = '';
  export let horizontal: boolean = false;
  
  // Convert data object to Chart.js format
  $: chartData = {
    labels: Object.keys(data).sort((a, b) => Number(a) - Number(b)),
    datasets: [{
      label: title,
      data: Object.keys(data).sort((a, b) => Number(a) - Number(b)).map(key => data[key]),
      backgroundColor: color + '80',
      borderColor: color,
      borderWidth: 1,
      borderRadius: 4,
      borderSkipped: false
    }]
  };
  
  $: chartOptions = {
    indexAxis: horizontal ? 'y' : 'x',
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
  type="bar" 
  data={chartData} 
  options={chartOptions} 
  {height} 
  {className}
/>
