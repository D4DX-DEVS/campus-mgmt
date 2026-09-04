import { useMemo, useState } from 'react';
import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  isToday,
  parseISO,
  startOfMonth,
  startOfWeek,
} from 'date-fns';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import type { CalendarEvent } from '@/services/operationsService';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const TYPE_STYLES: Record<string, { bg: string; text: string; dot: string; label: string }> = {
  holiday:  { bg: 'bg-red-50',     text: 'text-red-800',    dot: 'bg-red-500',    label: 'Holiday'  },
  event:    { bg: 'bg-blue-50',    text: 'text-blue-800',   dot: 'bg-blue-500',   label: 'Event'    },
  exam:     { bg: 'bg-purple-50',  text: 'text-purple-800', dot: 'bg-purple-500', label: 'Exam'     },
  meeting:  { bg: 'bg-amber-50',   text: 'text-amber-900',  dot: 'bg-amber-500',  label: 'Meeting'  },
  activity: { bg: 'bg-green-50',   text: 'text-green-800',  dot: 'bg-green-500',  label: 'Activity' },
  other:    { bg: 'bg-gray-100',   text: 'text-gray-700',   dot: 'bg-gray-500',   label: 'Other'    },
};

const toDateOnly = (value: string) => {
  const d = parseISO(value.slice(0, 10));
  d.setHours(0, 0, 0, 0);
  return d;
};

const eventSpansDay = (event: CalendarEvent, day: Date) => {
  const start = toDateOnly(event.startDate);
  const end = event.endDate ? toDateOnly(event.endDate) : start;
  const t = day.getTime();
  return t >= start.getTime() && t <= end.getTime();
};

interface AcademicCalendarMonthViewProps {
  events: CalendarEvent[];
  /** Called when the user clicks on an empty date cell to add an event */
  onDateClick?: (dateStr: string) => void;
}

export function AcademicCalendarMonthView({ events, onDateClick }: AcademicCalendarMonthViewProps) {
  const [currentMonth, setCurrentMonth] = useState(() => startOfMonth(new Date()));
  const [selectedEvent, setSelectedEvent] = useState<CalendarEvent | null>(null);

  const calendarDays = useMemo(() => {
    const monthStart = startOfMonth(currentMonth);
    const monthEnd = endOfMonth(currentMonth);
    return eachDayOfInterval({
      start: startOfWeek(monthStart),
      end: endOfWeek(monthEnd),
    });
  }, [currentMonth]);

  const eventsByDay = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>();
    for (const day of calendarDays) {
      const key = format(day, 'yyyy-MM-dd');
      map.set(key, events.filter((ev) => eventSpansDay(ev, day)));
    }
    return map;
  }, [calendarDays, events]);

  // Collect only the event types actually present this month for the legend
  const presentTypes = useMemo(() => {
    const types = new Set<string>();
    for (const dayEvents of eventsByDay.values()) {
      for (const ev of dayEvents) types.add(ev.type);
    }
    return Array.from(types);
  }, [eventsByDay]);

  return (
    <div className="rounded-xl border bg-card overflow-hidden">
      {/* Calendar header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3">
        <h2 className="text-lg font-semibold">{format(currentMonth, 'MMMM yyyy')}</h2>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setCurrentMonth(startOfMonth(new Date()))}
          >
            Today
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="h-8 w-8"
            onClick={() => setCurrentMonth((m) => addMonths(m, -1))}
            aria-label="Previous month"
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="h-8 w-8"
            onClick={() => setCurrentMonth((m) => addMonths(m, 1))}
            aria-label="Next month"
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {/* Weekday headers */}
      <div className="grid grid-cols-7 border-b bg-muted/30">
        {WEEKDAYS.map((day) => (
          <div key={day} className="px-2 py-2 text-center text-xs font-medium text-muted-foreground">
            {day}
          </div>
        ))}
      </div>

      {/* Day cells */}
      <div className="grid grid-cols-7 auto-rows-fr min-h-[520px]">
        {calendarDays.map((day) => {
          const key = format(day, 'yyyy-MM-dd');
          const dayEvents = eventsByDay.get(key) || [];
          const inMonth = isSameMonth(day, currentMonth);
          const today = isToday(day);

          return (
            <div
              key={key}
              className={`
                min-h-[88px] border-b border-r p-1.5 sm:p-2 group relative
                ${inMonth ? 'bg-background' : 'bg-muted/20'}
                ${onDateClick && inMonth ? 'cursor-pointer hover:bg-muted/30 transition-colors' : ''}
              `}
              onClick={() => {
                if (onDateClick && inMonth) onDateClick(key);
              }}
              role={onDateClick && inMonth ? 'button' : undefined}
              aria-label={onDateClick && inMonth ? `Add event on ${format(day, 'MMMM d, yyyy')}` : undefined}
              tabIndex={onDateClick && inMonth ? 0 : undefined}
              onKeyDown={(e) => {
                if ((e.key === 'Enter' || e.key === ' ') && onDateClick && inMonth) {
                  e.preventDefault();
                  onDateClick(key);
                }
              }}
            >
              <div className="mb-1 flex items-center justify-between">
                <span
                  className={`inline-flex h-7 w-7 items-center justify-center rounded-full text-xs font-medium ${
                    today
                      ? 'bg-primary text-primary-foreground'
                      : inMonth
                        ? 'text-foreground'
                        : 'text-muted-foreground'
                  }`}
                >
                  {format(day, 'd')}
                </span>
                {/* Quick-add button on hover */}
                {onDateClick && inMonth && (
                  <button
                    type="button"
                    className="opacity-0 group-hover:opacity-100 transition-opacity h-5 w-5 rounded flex items-center justify-center text-muted-foreground hover:text-primary hover:bg-primary/10"
                    onClick={(e) => { e.stopPropagation(); onDateClick(key); }}
                    aria-label={`Add event on ${format(day, 'MMMM d')}`}
                    tabIndex={-1}
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
              <div className="space-y-1">
                {dayEvents.slice(0, 3).map((ev) => {
                  const style = TYPE_STYLES[ev.type] || TYPE_STYLES.other;
                  return (
                    <button
                      key={`${ev._id}-${key}`}
                      type="button"
                      onClick={(e) => { e.stopPropagation(); setSelectedEvent(ev); }}
                      className={`w-full truncate rounded-md px-1.5 py-0.5 text-left text-[10px] sm:text-xs font-medium ${style.bg} ${style.text} hover:opacity-90`}
                      title={ev.title}
                    >
                      {ev.title}
                    </button>
                  );
                })}
                {dayEvents.length > 3 && (
                  <p className="px-1 text-[10px] text-muted-foreground">+{dayEvents.length - 3} more</p>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Event type legend — only shown when types are present */}
      {presentTypes.length > 0 && (
        <div className="flex flex-wrap items-center gap-3 border-t px-4 py-2.5 bg-muted/20">
          <span className="text-xs font-medium text-muted-foreground">Legend:</span>
          {presentTypes.map((type) => {
            const style = TYPE_STYLES[type] || TYPE_STYLES.other;
            return (
              <span key={type} className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <span className={`inline-block h-2.5 w-2.5 rounded-sm ${style.dot}`} aria-hidden="true" />
                {style.label}
              </span>
            );
          })}
        </div>
      )}

      {/* Empty state hint when no events this month */}
      {events.length === 0 && (
        <div className="border-t px-4 py-4 text-center text-sm text-muted-foreground">
          No events this month.{onDateClick ? ' Click any date to add one.' : ''}
        </div>
      )}

      {/* Event detail dialog */}
      <Dialog open={Boolean(selectedEvent)} onOpenChange={(open) => { if (!open) setSelectedEvent(null); }}>
        <DialogContent className="max-w-md">
          {selectedEvent && (
            <>
              <DialogHeader>
                <DialogTitle>{selectedEvent.title}</DialogTitle>
              </DialogHeader>
              <div className="space-y-3 text-sm">
                <div className="flex flex-wrap gap-2">
                  <Badge className={(TYPE_STYLES[selectedEvent.type] || TYPE_STYLES.other).bg}>
                    {(TYPE_STYLES[selectedEvent.type] || TYPE_STYLES.other).label}
                  </Badge>
                  <Badge variant="outline">{selectedEvent.audience}</Badge>
                  {selectedEvent.isHoliday && <Badge variant="destructive">Holiday</Badge>}
                </div>
                <p>
                  <span className="text-muted-foreground">Date: </span>
                  {format(toDateOnly(selectedEvent.startDate), 'dd MMM yyyy')}
                  {selectedEvent.endDate && !isSameDay(toDateOnly(selectedEvent.startDate), toDateOnly(selectedEvent.endDate))
                    ? ` – ${format(toDateOnly(selectedEvent.endDate), 'dd MMM yyyy')}`
                    : ''}
                </p>
                {selectedEvent.location && (
                  <p><span className="text-muted-foreground">Location: </span>{selectedEvent.location}</p>
                )}
                {selectedEvent.description && (
                  <p className="text-muted-foreground whitespace-pre-wrap">{selectedEvent.description}</p>
                )}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
