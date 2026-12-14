import { Pipe, PipeTransform } from '@angular/core';

const fmt = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });

/** "2026-12-13" -> "Dec 13, 2026", read as a calendar day so it never shifts with the time zone. */
@Pipe({ name: 'day' })
export class DayPipe implements PipeTransform {
  transform(value: string | null | undefined): string {
    if (!value) return '';
    const d = new Date(value.length === 10 ? value + 'T00:00:00Z' : value);
    return isNaN(d.getTime()) ? value : fmt.format(d);
  }
}
