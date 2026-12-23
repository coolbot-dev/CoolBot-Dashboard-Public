<script lang="ts">
  import { Calendar } from "$lib/components/ui/calendar";
  import { Button } from "$lib/components/ui/button";
  import * as Popover from "$lib/components/ui/popover";
  import { Calendar as CalendarIcon, Clock } from "lucide-svelte";
  import { cn } from "$lib/utils";
  import {
    type DateValue,
    CalendarDate,
    getLocalTimeZone,
    today,
  } from "@internationalized/date";
  import { Input } from "$lib/components/ui/input";

  interface Props {
    value?: string;
    disabled?: boolean;
    required?: boolean;
    placeholder?: string;
    id?: string;
    openUpward?: boolean;
    class?: string;
  }

  let {
    value = $bindable(""),
    disabled = false,
    required = false,
    placeholder = "Select date and time",
    id = "",
    openUpward = false,
    class: className = "",
  }: Props = $props();

  let open = $state(false);
  
  // Initialize with today's date
  let selectedDate = $state<DateValue>(today(getLocalTimeZone()));
  let hours = $state(12);
  let minutes = $state(0);
  let ampm = $state<"AM" | "PM">("PM");

  // Track if we're syncing to prevent loops
  let syncingFromValue = $state(false);

  // Parse value string into date and time
  function parseValue(val: string): { date: DateValue; hour: number; minute: number; ampm: "AM" | "PM" } | null {
    if (!val || val.trim() === "") return null;
    
    try {
      const [datePart, timePart] = val.split("T");
      if (!datePart || !timePart) return null;

      const [year, month, day] = datePart.split("-").map(Number);
      if (!year || month < 1 || month > 12 || day < 1 || day > 31) return null;

      const date = new CalendarDate(year, month, day);
      const [hour24, minute] = timePart.split(":").map(Number);
      
      if (isNaN(hour24) || isNaN(minute)) return null;

      let hour12: number;
      let ampmValue: "AM" | "PM";
      
      if (hour24 === 0) {
        hour12 = 12;
        ampmValue = "AM";
      } else if (hour24 < 12) {
        hour12 = hour24;
        ampmValue = "AM";
      } else if (hour24 === 12) {
        hour12 = 12;
        ampmValue = "PM";
      } else {
        hour12 = hour24 - 12;
        ampmValue = "PM";
      }

      return { date, hour: hour12, minute: minute || 0, ampm: ampmValue };
    } catch (e) {
      console.error("Failed to parse value:", e);
      return null;
    }
  }

  // Format date and time into value string
  function formatValue(date: DateValue, hour12: number, minute: number, ampmValue: "AM" | "PM"): string {
    let hour24 = hour12;
    if (ampmValue === "AM" && hour12 === 12) {
      hour24 = 0;
    } else if (ampmValue === "PM" && hour12 !== 12) {
      hour24 = hour12 + 12;
    }

    const year = date.year;
    const month = String(date.month).padStart(2, "0");
    const day = String(date.day).padStart(2, "0");
    const hourStr = String(hour24).padStart(2, "0");
    const minuteStr = String(minute).padStart(2, "0");

    return `${year}-${month}-${day}T${hourStr}:${minuteStr}`;
  }

  // Track last synced value to prevent unnecessary updates
  let lastSyncedValue = $state<string | null>(null);

  // Sync from value prop to internal state
  $effect(() => {
    // Skip if we're currently syncing from internal state to value
    if (syncingFromValue) return;
    
    // Skip if value hasn't changed
    if (value === lastSyncedValue) return;
    
    const parsed = parseValue(value);
    if (parsed) {
      // Only update if the parsed values are different
      const currentValue = formatValue(selectedDate, hours, minutes, ampm);
      if (currentValue !== value) {
        syncingFromValue = true;
        selectedDate = parsed.date;
        hours = parsed.hour;
        minutes = parsed.minute;
        ampm = parsed.ampm;
        lastSyncedValue = value;
        // Reset flag after state updates
        setTimeout(() => {
          syncingFromValue = false;
        }, 0);
      } else {
        lastSyncedValue = value;
      }
    } else if (!value || value.trim() === "") {
      // If value is empty, use today's date but don't update value
      const todayDate = today(getLocalTimeZone());
      if (selectedDate.year !== todayDate.year || 
          selectedDate.month !== todayDate.month || 
          selectedDate.day !== todayDate.day) {
        syncingFromValue = true;
        selectedDate = todayDate;
        lastSyncedValue = value;
        setTimeout(() => {
          syncingFromValue = false;
        }, 0);
      } else {
        lastSyncedValue = value;
      }
    }
  });

  // Sync from internal state to value prop
  function updateValue() {
    if (syncingFromValue) return;
    
    const newValue = formatValue(selectedDate, hours, minutes, ampm);
    if (newValue !== value && newValue !== lastSyncedValue) {
      syncingFromValue = true;
      value = newValue;
      lastSyncedValue = newValue;
      setTimeout(() => {
        syncingFromValue = false;
      }, 0);
    }
  }

  // Update value when date changes
  $effect(() => {
    if (syncingFromValue) return;
    // Access selectedDate to track it
    const _ = selectedDate;
    updateValue();
  });

  // Update value when time changes
  $effect(() => {
    if (syncingFromValue) return;
    // Access time values to track them
    const _ = hours;
    const __ = minutes;
    const ___ = ampm;
    updateValue();
  });

  function formatDisplay(): string {
    if (!value || value.trim() === "") return placeholder;

    try {
      const parsed = parseValue(value);
      if (!parsed) return placeholder;

      const { date, hour, minute, ampm: ampmValue } = parsed;
      const jsDate = new Date(date.year, date.month - 1, date.day, 
        ampmValue === "AM" && hour === 12 ? 0 : 
        ampmValue === "PM" && hour !== 12 ? hour + 12 : hour, 
        minute);

      return jsDate.toLocaleString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
      });
    } catch {
      return placeholder;
    }
  }

  function setToday() {
    const todayDate = today(getLocalTimeZone());
    const now = new Date();
    
    syncingFromValue = true;
    selectedDate = todayDate;
    
    const currentHour = now.getHours();
    if (currentHour === 0) {
      hours = 12;
      ampm = "AM";
    } else if (currentHour < 12) {
      hours = currentHour;
      ampm = "AM";
    } else if (currentHour === 12) {
      hours = 12;
      ampm = "PM";
    } else {
      hours = currentHour - 12;
      ampm = "PM";
    }
    minutes = now.getMinutes();
    
    setTimeout(() => {
      syncingFromValue = false;
      updateValue();
    }, 0);
  }

  function clearValue() {
    syncingFromValue = true;
    const todayDate = today(getLocalTimeZone());
    selectedDate = todayDate;
    hours = 12;
    minutes = 0;
    ampm = "PM";
    value = "";
    setTimeout(() => {
      syncingFromValue = false;
    }, 0);
  }


  const inputId = $derived(id || `datetime-picker-${Math.random().toString(36).substr(2, 9)}`);
</script>

<Popover.Root bind:open>
  <Popover.Trigger>
    {#snippet child({ props })} 
      <Button
        id={inputId}
        variant="outline"
        class={cn(
          "w-full justify-start text-left font-normal",
          !value && "text-muted-foreground",
          required && !value && "border-destructive",
          className
        )}
        disabled={disabled}
        {...props}
      >
        <CalendarIcon class="mr-2 h-4 w-4" />
        <span>{formatDisplay()}</span>
      </Button>
    {/snippet}
  </Popover.Trigger>
  <Popover.Content 
    class="w-auto p-0" 
    align="start"
    side={openUpward ? "top" : "bottom"}
    sideOffset={8}
  >
    {#key selectedDate ? `${selectedDate.year}-${selectedDate.month}-${selectedDate.day}` : 'empty'}
      <Calendar 
        value={selectedDate}
        type="single"
        {...({ onvaluechange: (e: any) => {
          if (e.detail && !syncingFromValue) {
            selectedDate = e.detail;
          }
        } } as any)}
      />
    {/key}
    <div class="border-t p-3 space-y-3">
      <div class="flex items-center gap-2">
        <Clock class="h-4 w-4 text-muted-foreground" />
        <span class="text-sm font-medium">Time</span>
      </div>
      <div class="flex items-center gap-2">
        <label for="{inputId}-hours" class="sr-only">Hours</label>
        <Input
          id="{inputId}-hours"
          type="number"
          min="1"
          max="12"
          bind:value={hours}
          class="w-16"
          oninput={() => {
            if (hours < 1) hours = 1;
            if (hours > 12) hours = 12;
            updateValue();
          }}
          disabled={disabled}
          placeholder="HH"
        />
        <span class="text-muted-foreground">:</span>
        <label for="{inputId}-minutes" class="sr-only">Minutes</label>
        <Input
          id="{inputId}-minutes"
          type="number"
          min="0"
          max="59"
          bind:value={minutes}
          class="w-16"
          oninput={() => {
            if (minutes < 0) minutes = 0;
            if (minutes > 59) minutes = 59;
            updateValue();
          }}
          disabled={disabled}
          placeholder="MM"
        />
        <div class="flex gap-1">
          <Button
            variant={ampm === "AM" ? "default" : "outline"}
            size="sm"
            onclick={() => {
              ampm = "AM";
              updateValue();
            }}
            disabled={disabled}
          >
            AM
          </Button>
          <Button
            variant={ampm === "PM" ? "default" : "outline"}
            size="sm"
            onclick={() => {
              ampm = "PM";
              updateValue();
            }}
            disabled={disabled}
          >
            PM
          </Button>
        </div>
      </div>
      <div class="flex gap-2">
        <Button variant="outline" size="sm" onclick={setToday} class="flex-1" disabled={disabled}>
          Today
        </Button>
        <Button variant="outline" size="sm" onclick={clearValue} class="flex-1" disabled={disabled}>
          Clear
        </Button>
      </div>
    </div>
  </Popover.Content>
</Popover.Root>
