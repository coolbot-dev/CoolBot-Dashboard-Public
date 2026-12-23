<script lang="ts">
  import { Button } from "$lib/components/ui/button";
  import * as Popover from "$lib/components/ui/popover";
  import { Calendar as CalendarIcon, Clock, ChevronLeft, ChevronRight } from "lucide-svelte";
  import { cn } from "$lib/utils";
  import {
    type DateValue,
    CalendarDate,
    getLocalTimeZone,
    today,
    isSameDay,
    startOfMonth,
    endOfMonth,
    startOfWeek,
    endOfWeek,
    toCalendarDate,
  } from "@internationalized/date";
  import { Input } from "$lib/components/ui/input";
  import { Label } from "$lib/components/ui/label";

  interface Props {
    value?: string | number; // Can be local time string (YYYY-MM-DDTHH:mm) or UTC timestamp (seconds)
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
  
  // Internal state - only initialize with date if value is provided
  let selectedDate = $state<DateValue | undefined>(undefined);
  let timeValue = $state("12:00");
  let currentMonth = $state<DateValue>(today(getLocalTimeZone()));

  // Parse value string (format: YYYY-MM-DDTHH:mm in local time)
  // If value is a UTC timestamp (number), convert to local time
  function parseValue(val: string | number): { date: DateValue; time: string } | null {
    if (!val) return null;
    
    try {
      // If it's a number (Unix timestamp in seconds), convert from UTC to local
      if (typeof val === 'number') {
        // Create Date from UTC timestamp (seconds -> milliseconds)
        const utcDate = new Date(val * 1000);
        
        // Get local time components (JavaScript Date automatically converts to local timezone)
        const year = utcDate.getFullYear();
        const month = utcDate.getMonth() + 1; // getMonth() returns 0-11
        const day = utcDate.getDate();
        const hour = utcDate.getHours();
        const minute = utcDate.getMinutes();
        
        const date = new CalendarDate(year, month, day);
        const time = `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
        return { date, time };
      }
      
      // Otherwise parse as local time string (format: YYYY-MM-DDTHH:mm)
      const valStr = String(val);
      if (!valStr || valStr.trim() === "") return null;
      
      const [datePart, timePart] = valStr.split("T");
      if (!datePart || !timePart) return null;

      const [year, month, day] = datePart.split("-").map(Number);
      if (!year || month < 1 || month > 12 || day < 1 || day > 31) return null;

      const date = new CalendarDate(year, month, day);
      const [hour, minute] = timePart.split(":").map(Number);
      if (isNaN(hour) || isNaN(minute)) return null;
      
      const time = `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
      return { date, time };
    } catch {
      return null;
    }
  }

  // Format to value string (local time format: YYYY-MM-DDTHH:mm)
  // The parent component should convert this to UTC timestamp when saving
  function formatValue(date: DateValue, time: string): string {
    const year = date.year;
    const month = String(date.month).padStart(2, "0");
    const day = String(date.day).padStart(2, "0");
    return `${year}-${month}-${day}T${time}`;
  }
  
  // Helper to convert local time string to UTC timestamp (for saving to backend)
  // This properly converts local time to UTC timestamp
  export function toUTCTimestamp(localTimeString: string): number | null {
    if (!localTimeString || localTimeString.trim() === "") return null;
    try {
      // Parse as local time (JavaScript Date interprets YYYY-MM-DDTHH:mm as local time)
      const localDate = new Date(localTimeString);
      if (isNaN(localDate.getTime())) return null;
      
      // getTime() returns UTC milliseconds since epoch
      // Divide by 1000 to get seconds (Unix timestamp format)
      return Math.floor(localDate.getTime() / 1000);
    } catch {
      return null;
    }
  }
  
  // Helper to convert UTC timestamp to local time string (for loading from backend)
  // This properly converts UTC to the user's local timezone
  export function fromUTCTimestamp(utcTimestamp: number): string | null {
    if (!utcTimestamp) return null;
    try {
      // Create Date from UTC timestamp (seconds -> milliseconds)
      // JavaScript Date automatically converts to local timezone when accessing get* methods
      const localDate = new Date(utcTimestamp * 1000);
      
      const year = localDate.getFullYear();
      const month = String(localDate.getMonth() + 1).padStart(2, "0"); // getMonth() returns 0-11
      const day = String(localDate.getDate()).padStart(2, "0");
      const hour = String(localDate.getHours()).padStart(2, "0"); // Already in local time
      const minute = String(localDate.getMinutes()).padStart(2, "0"); // Already in local time
      return `${year}-${month}-${day}T${hour}:${minute}`;
    } catch {
      return null;
    }
  }

  // Sync from value prop
  $effect(() => {
    // Handle both string (local time) and number (UTC timestamp) formats
    let valueToParse: string | number = value;
    
    // If value is empty, clear selectedDate
    if (!value || (typeof value === 'string' && value.trim() === '')) {
      selectedDate = undefined;
      return;
    }
    
    // If value is a number (UTC timestamp in seconds), convert to local time string first
    if (typeof value === 'number') {
      const localTimeStr = fromUTCTimestamp(value);
      if (localTimeStr) {
        valueToParse = localTimeStr;
      } else {
        selectedDate = undefined;
        return;
      }
    }
    
    const parsed = parseValue(valueToParse);
    if (parsed) {
      selectedDate = parsed.date;
      timeValue = parsed.time;
      currentMonth = startOfMonth(parsed.date);
    } else {
      selectedDate = undefined;
    }
  });

  // Sync to value prop
  function updateValue() {
    if (!selectedDate) {
      // If no date selected, set value to empty string
      if (value !== '') {
        value = '';
      }
      return;
    }
    
    const newValue = formatValue(selectedDate, timeValue);
    if (newValue !== value) {
      value = newValue;
    }
  }

  // Update value when date or time changes
  $effect(() => {
    updateValue();
  });

  // Format display
  function formatDisplay(): string {
    // If value is empty or selectedDate is undefined, show placeholder
    if (!value || (typeof value === 'string' && value.trim() === '') || !selectedDate) {
      return placeholder;
    }
    
    try {
      const [hour, minute] = timeValue.split(":").map(Number);
      const jsDate = new Date(selectedDate.year, selectedDate.month - 1, selectedDate.day, hour, minute);
      
      if (isNaN(jsDate.getTime())) return placeholder;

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

  const displayText = $derived(formatDisplay());

  // Calendar helpers
  function getDaysInMonth(month: DateValue): DateValue[] {
    const start = startOfMonth(month);
    const end = endOfMonth(month);
    const days: DateValue[] = [];
    
    for (let date = start; date.compare(end) <= 0; date = date.add({ days: 1 })) {
      days.push(date);
    }
    
    return days;
  }

  function getCalendarDays(month: DateValue): (DateValue | null)[] {
    const days = getDaysInMonth(month);
    const firstDay = startOfWeek(startOfMonth(month), "en-US");
    const lastDay = endOfWeek(endOfMonth(month), "en-US");
    const calendarDays: (DateValue | null)[] = [];
    
    // Add days before month start
    let current = firstDay;
    while (current.compare(startOfMonth(month)) < 0) {
      calendarDays.push(current);
      current = current.add({ days: 1 });
    }
    
    // Add month days
    days.forEach(day => calendarDays.push(day));
    
    // Add days after month end
    current = endOfMonth(month).add({ days: 1 });
    while (current.compare(lastDay) <= 0) {
      calendarDays.push(current);
      current = current.add({ days: 1 });
    }
    
    return calendarDays;
  }

  function selectDate(date: DateValue) {
    selectedDate = date;
    currentMonth = startOfMonth(date);
    updateValue();
  }

  function previousMonth() {
    currentMonth = currentMonth.subtract({ months: 1 });
  }

  function nextMonth() {
    currentMonth = currentMonth.add({ months: 1 });
  }

  function setToday() {
    const todayDate = today(getLocalTimeZone());
    const now = new Date();
    selectedDate = todayDate;
    currentMonth = startOfMonth(todayDate);
    timeValue = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
    updateValue();
  }

  function clearValue() {
    selectedDate = undefined;
    timeValue = "12:00";
    value = "";
    // Keep currentMonth as is for better UX (user can still see calendar)
  }

  const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const monthNames = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December"
  ];

  const calendarDays = $derived(getCalendarDays(currentMonth));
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
        <span>{displayText}</span>
      </Button>
    {/snippet}
  </Popover.Trigger>
  <Popover.Content 
    class="w-auto p-0" 
    align="start"
    side={openUpward ? "top" : "bottom"}
    sideOffset={8}
  >
    <div class="p-3">
      <!-- Calendar Header -->
      <div class="flex items-center justify-between mb-4">
        <Button
          variant="ghost"
          size="icon"
          class="h-7 w-7"
          onclick={previousMonth}
          disabled={disabled}
        >
          <ChevronLeft class="h-4 w-4" />
        </Button>
        <div class="font-semibold">
          {monthNames[currentMonth.month - 1]} {currentMonth.year}
        </div>
        <Button
          variant="ghost"
          size="icon"
          class="h-7 w-7"
          onclick={nextMonth}
          disabled={disabled}
        >
          <ChevronRight class="h-4 w-4" />
        </Button>
      </div>

      <!-- Calendar Grid -->
      <div class="grid grid-cols-7 gap-1 mb-2">
        {#each weekdays as weekday}
          <div class="text-center text-sm font-medium text-muted-foreground h-8 flex items-center justify-center">
            {weekday}
          </div>
        {/each}
      </div>

      <div class="grid grid-cols-7 gap-1">
        {#each calendarDays as day}
          {#if day}
            {@const isCurrentMonth = day.month === currentMonth.month}
            {@const isSelected = selectedDate !== undefined && isSameDay(day, selectedDate)}
            {@const isToday = isSameDay(day, today(getLocalTimeZone()))}
            <Button
              variant="ghost"
              size="icon"
              class={cn(
                "h-9 w-9 p-0 font-normal",
                !isCurrentMonth && "text-muted-foreground opacity-50",
                isToday && !isSelected && "bg-accent text-accent-foreground",
                isSelected && "bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground"
              )}
              onclick={() => selectDate(day)}
              disabled={disabled}
            >
              {day.day}
            </Button>
          {:else}
            <div class="h-9 w-9"></div>
          {/if}
        {/each}
      </div>
    </div>

    <!-- Time Picker -->
    <div class="border-t p-3 space-y-3">
      <div class="flex items-center gap-2">
        <Clock class="h-4 w-4 text-muted-foreground" />
        <span class="text-sm font-medium">Time</span>
      </div>
      <div>
        <Label for="{inputId}-time" class="sr-only">Time</Label>
        <Input
          id="{inputId}-time"
          type="time"
          step="60"
          bind:value={timeValue}
          disabled={disabled}
          class="appearance-none [&::-webkit-calendar-picker-indicator]:hidden [&::-webkit-calendar-picker-indicator]:appearance-none"
          oninput={updateValue}
        />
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

