
<script lang="ts">
    import Calendar from "$lib/components/ui/calendar/calendar.svelte";
    import { CalendarDate } from "@internationalized/date";
    import * as Card from "$lib/components/ui/card/index.js";
    import { Label } from "$lib/components/ui/label/index.js";
    import { Input } from "$lib/components/ui/input/index.js";
  
    let value = $state<CalendarDate | undefined>(new CalendarDate(2025, 6, 12));
  </script>
  
  <Card.Root class="w-fit py-4">
    <Card.Content class="px-4">
      <Calendar
        type="single"
        bind:value
        class="bg-transparent p-0 [--cell-size:--spacing(10.5)]"
      />
    </Card.Content>
    <Card.Footer class="*:[div]:w-full flex gap-2 border-t px-4 !pt-4">
      <div>
        <Label for="time-from" class="sr-only">Start Time</Label>
        <Input
          id="time"
          type="time"
          step="60"
          value="10:30"
          class="appearance-none [&::-webkit-calendar-picker-indicator]:hidden [&::-webkit-calendar-picker-indicator]:appearance-none"
        />
      </div>
    </Card.Footer>
  </Card.Root>
  