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
    parseDate,
    toCalendarDate,
  } from "@internationalized/date";
  import { Input } from "$lib/components/ui/input";

  interface Props {
    value?: string;
    placeholder?: string;
    disabled?: boolean;
    class?: string;
  }

  let {
    value = $bindable(""),
    placeholder = "Select date and time",
    disabled = false,
    class: className = "",
  }: Props = $props();

  let open = $state(false);
  // Initialize with today's date to ensure Calendar always has a valid date
  let selectedDate = $state<DateValue>(today(getLocalTimeZone()));
  let hours = $state(12);
  let minutes = $state(0);
  let ampm = $state<"AM" | "PM">("PM");

  // Parse initial value
  $effect(() => {
    if (value) {
      try {
        const [datePart, timePart] = value.split("T");
        if (datePart && timePart) {
          const [year, month, day] = datePart.split("-").map(Number);
          // Validate date values
          if (year && month >= 1 && month <= 12 && day >= 1 && day <= 31) {
            selectedDate = new CalendarDate(year, month, day);

            const [hour, minute] = timePart.split(":").map(Number);
            if (hour === 0) {
              hours = 12;
              ampm = "AM";
            } else if (hour < 12) {
              hours = hour;
              ampm = "AM";
            } else if (hour === 12) {
              hours = 12;
              ampm = "PM";
            } else {
              hours = hour - 12;
              ampm = "PM";
            }
            minutes = minute;
          } else {
            // Invalid date, use today
            selectedDate = today(getLocalTimeZone());
          }
        } else {
          // Invalid format, use today
          selectedDate = today(getLocalTimeZone());
        }
      } catch (e) {
        console.error("Failed to parse date value:", e);
        selectedDate = today(getLocalTimeZone());
      }
    }
  });

  // Update value when date or time changes
  function updateValue() {
    let hour24 = hours;
    if (ampm === "AM" && hours === 12) {
      hour24 = 0;
    } else if (ampm === "PM" && hours !== 12) {
      hour24 = hours + 12;
    }

    const year = selectedDate.year;
    const month = String(selectedDate.month).padStart(2, "0");
    const day = String(selectedDate.day).padStart(2, "0");
    const hourStr = String(hour24).padStart(2, "0");
    const minuteStr = String(minutes).padStart(2, "0");

    value = `${year}-${month}-${day}T${hourStr}:${minuteStr}`;
  }

  // Update value when selectedDate changes
  $effect(() => {
    updateValue();
  });

  // Update value when time changes
  $effect(() => {
    updateValue();
  });

  function formatDisplay(): string {
    if (!value) return placeholder;

    try {
      const [datePart, timePart] = value.split("T");
      if (!datePart || !timePart) return placeholder;

      const [year, month, day] = datePart.split("-").map(Number);
      const [hour, minute] = timePart.split(":").map(Number);

      const date = new Date(year, month - 1, day, hour, minute);
      return date.toLocaleString("en-US", {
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
    const now = new Date();
    selectedDate = toCalendarDate(now, getLocalTimeZone());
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
    updateValue();
  }

  function clearValue() {
    selectedDate = today(getLocalTimeZone());
    hours = 12;
    minutes = 0;
    ampm = "PM";
    value = "";
  }
</script>

<Popover.Root bind:open>
  <Popover.Trigger>
    {#snippet child({ props })}
      <Button
        variant="outline"
        class={cn(
          "w-full justify-start text-left font-normal",
          !value && "text-muted-foreground",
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
  <Popover.Content class="w-auto p-0" align="start">
    <Calendar 
      bind:value={selectedDate} 
      type="single" 
    />
    <div class="border-t p-3 space-y-3">
      <div class="flex items-center gap-2">
        <Clock class="h-4 w-4 text-muted-foreground" />
        <span class="text-sm font-medium">Time</span>
      </div>
      <div class="flex items-center gap-2">
        <Input
          type="number"
          min="1"
          max="12"
          bind:value={hours}
          class="w-16"
          onchange={updateValue}
        />
        <span class="text-muted-foreground">:</span>
        <Input
          type="number"
          min="0"
          max="59"
          bind:value={minutes}
          class="w-16"
          onchange={updateValue}
        />
        <div class="flex gap-1">
          <Button
            variant={ampm === "AM" ? "default" : "outline"}
            size="sm"
            onclick={() => {
              ampm = "AM";
              updateValue();
            }}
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
          >
            PM
          </Button>
        </div>
      </div>
      <div class="flex gap-2">
        <Button variant="outline" size="sm" onclick={setToday} class="flex-1">
          Today
        </Button>
        <Button variant="outline" size="sm" onclick={clearValue} class="flex-1">
          Clear
        </Button>
      </div>
    </div>
  </Popover.Content>
</Popover.Root>

