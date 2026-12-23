// src/lib/types/metrics.ts
export interface MetricCounter {
  name: string;
  tags: Record<string, string>;
  value: number;
  lastUpdated: number;
  createdAt: number;
}

export interface MetricTimer {
  name: string;
  tags: Record<string, string>;
  count: number;
  totalTimeMs: number;
  averageTimeMs: number;
  minTimeMs: number;
  maxTimeMs: number;
  percentile50: number;
  percentile95: number;
  percentile99: number;
  lastUpdated: number;
  createdAt: number;
}

export interface MetricGauge {
  name: string;
  tags: Record<string, string>;
  value: number;
  lastUpdated: number;
  createdAt: number;
}

export interface MetricsData {
  counters: MetricCounter[];
  timers: MetricTimer[];
  gauges: MetricGauge[];
  timestamp: number;
  cache_stats?: {
    cachedCounters: number;
    cachedTimers: number;
    cachedGauges: number;
    totalCached: number;
  };
}

export interface HealthData {
  status: string;
  timestamp: number;
  version: string;
  database: {
    status: string;
    connectionPool: any;
  };
  discord: {
    status: string;
    guilds: number;
    ping: number;
  };
  application: {
    uptime_ms: number;
    active_threads: number;
    available_processors: number;
  };
  memory: {
    used_mb: number;
    free_mb: number;
    heap_allocated_mb: number;
    heap_max_mb: number;
    heap_usage_percent: number;
    max_heap_usage_percent: number;
  };
  metrics: {
    commands_executed_recent: number;
    api_requests_recent: number;
    metrics_collection_status: string;
  };
}

export interface SystemInfo {
  jvm: {
    java_version: string;
    java_vendor: string;
    jvm_name: string;
    jvm_version: string;
    os_name: string;
    os_version: string;
    os_arch: string;
    available_processors: number;
    active_threads: number;
  };
  memory: {
    heap_used_bytes: number;
    heap_used_mb: number;
    heap_free_bytes: number;
    heap_free_mb: number;
    heap_allocated_bytes: number;
    heap_allocated_mb: number;
    heap_max_bytes: number;
    heap_max_mb: number;
    heap_usage_percent: number;
    max_heap_usage_percent: number;
  };
  application: {
    name: string;
    version: string;
    uptime_ms: number;
    uptime_hours: number;
    connected_guilds: number;
    discord_ping: number;
    discord_status: string;
  };
  database: {
    type: string;
    healthy: boolean;
    connection_url: string;
    database_name: string;
  };
  system: {
    system_load_average: number;
    process_cpu_time: number;
    total_physical_memory: number;
    free_physical_memory: number;
  };
  timestamp: number;
}





