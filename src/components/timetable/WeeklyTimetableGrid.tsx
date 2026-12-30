import { useMemo } from "react";

export interface WeeklyCalendarSlot {
  id: string;
  day_of_week: number; // 1=Mon .. 7=Sun
  start_time: string; // HH:MM
  end_time: string; // HH:MM
  title: string;
  subtitle?: string | null;
}

const SEVEN_DAYS = [
  { num: 1, label: "Monday", short: "Mon" },
  { num: 2, label: "Tuesday", short: "Tue" },
  { num: 3, label: "Wednesday", short: "Wed" },
  { num: 4, label: "Thursday", short: "Thu" },
  { num: 5, label: "Friday", short: "Fri" },
  { num: 6, label: "Saturday", short: "Sat" },
  { num: 7, label: "Sunday", short: "Sun" },
];

function toHourNum(hhmm: string): number {
  const [hStr] = hhmm.split(":");
  const h = Number(hStr);
  return Number.isFinite(h) ? Math.max(0, Math.min(23, h)) : 8;
}

interface WeeklyTimetableGridProps {
  slots: WeeklyCalendarSlot[];
  editMode: boolean;
  daysCount?: 6 | 7;
  onSelectSlot?: (slot: WeeklyCalendarSlot) => void;
  onDeleteSlot?: (id: string) => void;
  onClickEmptyCell?: (dayOfWeek: number, startTime: string) => void;
}

export function WeeklyTimetableGrid({
  slots,
  editMode,
  daysCount = 7,
  onSelectSlot,
  onDeleteSlot,
  onClickEmptyCell,
}: WeeklyTimetableGridProps) {
  const days = SEVEN_DAYS.slice(0, daysCount);

  // Build vertical time rows spanning at least 07:00–19:00, expanding if slots fall outside
  const hours = useMemo(() => {
    let minHour = 7;
    let maxHour = 19;
    for (const s of slots) {
      minHour = Math.min(minHour, toHourNum(s.start_time));
      maxHour = Math.max(maxHour, toHourNum(s.end_time));
    }
    const list: number[] = [];
    for (let h = minHour; h <= Math.min(22, maxHour); h++) {
      list.push(h);
    }
    return list;
  }, [slots]);

  return (
    <div className="overflow-x-auto rounded-[16px] border border-[var(--color-border)] bg-[var(--color-surf)] shadow-[var(--shadow-sm)]">
      <table className="w-full min-w-[820px] table-fixed border-collapse text-left">
        <thead>
          <tr className="border-b border-[var(--color-border)] bg-[var(--color-surf-2)]">
            <th className="w-[78px] px-3 py-2.5 text-[11px] font-bold uppercase tracking-wide text-[var(--color-muted)]">
              Time
            </th>
            {days.map((d) => (
              <th
                key={d.num}
                className="border-l border-[var(--color-border)] px-2.5 py-2.5 text-center text-[12px] font-bold text-[var(--color-txt)]"
              >
                {d.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--color-border)]">
          {hours.map((hour) => {
            const hourLabel = `${String(hour).padStart(2, "0")}:00`;
            return (
              <tr key={hour} className="align-top">
                <td className="bg-[var(--color-surf-2)]/50 px-3 py-2.5 font-mono-num text-[11.5px] font-semibold text-[var(--color-muted)]">
                  {hourLabel}
                </td>
                {days.map((d) => {
                  const cellSlots = slots
                    .filter(
                      (s) =>
                        s.day_of_week === d.num &&
                        toHourNum(s.start_time) === hour,
                    )
                    .sort((a, b) => a.start_time.localeCompare(b.start_time));

                  return (
                    <td
                      key={d.num}
                      className="min-h-[54px] border-l border-[var(--color-border)] p-1.5 align-top"
                    >
                      <div className="space-y-1.5">
                        {cellSlots.map((slot) => (
                          <div
                            key={slot.id}
                            className="group relative rounded-[8px] border border-[var(--color-primary)]/25 bg-[var(--color-primary-bg)] p-2 text-[11.5px]"
                          >
                            <div className="font-mono-num text-[11px] font-bold text-[var(--color-primary)]">
                              {slot.start_time}–{slot.end_time}
                            </div>
                            <div className="mt-0.5 font-bold leading-snug text-[var(--color-txt)]">
                              {slot.title}
                            </div>
                            {slot.subtitle && (
                              <div className="mt-0.5 truncate text-[10.5px] text-[var(--color-txt-2)]">
                                {slot.subtitle}
                              </div>
                            )}
                            {editMode && (
                              <div className="mt-1.5 flex items-center gap-2 border-t border-[var(--color-border)]/60 pt-1">
                                {onSelectSlot && (
                                  <button
                                    type="button"
                                    onClick={() => onSelectSlot(slot)}
                                    className="text-[10.5px] font-bold text-[var(--color-primary)] hover:underline"
                                  >
                                    Edit
                                  </button>
                                )}
                                {onDeleteSlot && (
                                  <button
                                    type="button"
                                    onClick={() => onDeleteSlot(slot.id)}
                                    className="text-[10.5px] font-bold text-[var(--color-red)] hover:underline"
                                  >
                                    Remove
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        ))}

                        {editMode && onClickEmptyCell && (
                          <button
                            type="button"
                            onClick={() => onClickEmptyCell(d.num, hourLabel)}
                            className="w-full rounded-[6px] border border-dashed border-[var(--color-border)] py-1 text-[10.5px] font-semibold text-[var(--color-muted)] transition-colors hover:border-[var(--color-primary)] hover:text-[var(--color-primary)]"
                          >
                            + Add
                          </button>
                        )}
                      </div>
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
