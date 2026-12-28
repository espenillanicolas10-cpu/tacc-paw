import type { RunItemType } from './enums';

export interface TimelineItemInput {
  durationSeconds: number;
  itemType: RunItemType;
}

export interface TimelineResult {
  itemStartTimes: string[];
  totalDurationSeconds: number;
  estimatedEndTime: string;
}

function parseTimeToSeconds(time: string): number {
  const parts = time.split(':').map((p) => Number.parseInt(p, 10));
  const hours = Number.isFinite(parts[0]) ? (parts[0] ?? 0) : 0;
  const minutes = Number.isFinite(parts[1]) ? (parts[1] ?? 0) : 0;
  const seconds = Number.isFinite(parts[2]) ? (parts[2] ?? 0) : 0;
  return hours * 3600 + minutes * 60 + seconds;
}

function formatSecondsAsTime(totalSeconds: number): string {
  const normalized = ((totalSeconds % 86400) + 86400) % 86400;
  const hours = Math.floor(normalized / 3600);
  const minutes = Math.floor((normalized % 3600) / 60);
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

export function computeTimelineTimestamps(
  startTime: string,
  items: TimelineItemInput[],
): TimelineResult {
  let cursor = parseTimeToSeconds(startTime);
  let totalDurationSeconds = 0;
  const itemStartTimes: string[] = [];

  for (const item of items) {
    itemStartTimes.push(formatSecondsAsTime(cursor));
    const step = Math.max(0, item.durationSeconds);
    if (item.itemType !== 'header' || step > 0) {
      cursor += step;
      totalDurationSeconds += step;
    }
  }

  return {
    itemStartTimes,
    totalDurationSeconds,
    estimatedEndTime: formatSecondsAsTime(cursor),
  };
}

export function formatDurationLabel(seconds: number): string {
  if (seconds <= 0) return '—';
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;

  if (hrs > 0) return `${hrs}h ${mins}m`;
  if (mins > 0 && secs > 0) return `${mins}m ${secs}s`;
  if (mins > 0) return `${mins}m`;
  return `${secs}s`;
}
