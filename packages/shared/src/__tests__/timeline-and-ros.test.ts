import { describe, expect, it } from 'vitest';
import {
  computeTimelineTimestamps,
  createTemplateRequestSchema,
  dateStringSchema,
  formatDurationLabel,
  timeStringSchema,
  updateRunOfShowItemRequestSchema,
} from '../index';

describe('@paw/shared timeline & run-of-show schemas', () => {
  it('computes sequential timestamps accurately including headers and wrap', () => {
    const res = computeTimelineTimestamps('09:00', [
      { itemType: 'header', durationSeconds: 0 },
      { itemType: 'segment', durationSeconds: 300 },
      { itemType: 'song', durationSeconds: 360 },
      { itemType: 'segment', durationSeconds: 2400 },
    ]);

    expect(res.itemStartTimes).toEqual(['09:00', '09:00', '09:05', '09:11']);
    expect(res.totalDurationSeconds).toBe(3060);
    expect(res.estimatedEndTime).toBe('09:51');

    const wrap = computeTimelineTimestamps('23:50', [
      { itemType: 'segment', durationSeconds: 1200 },
    ]);
    expect(wrap.estimatedEndTime).toBe('00:10');
  });

  it('formats duration labels readably', () => {
    expect(formatDurationLabel(0)).toBe('—');
    expect(formatDurationLabel(300)).toBe('5m');
    expect(formatDurationLabel(90)).toBe('1m 30s');
    expect(formatDurationLabel(3600)).toBe('1h 0m');
  });

  it('validates template and ROS update payloads', () => {
    expect(updateRunOfShowItemRequestSchema.safeParse({}).success).toBe(false);
    expect(
      updateRunOfShowItemRequestSchema.safeParse({ cueTech: 'Mute mic 2' })
        .success,
    ).toBe(true);
    expect(
      createTemplateRequestSchema.safeParse({ name: 'Empty', items: [] })
        .success,
    ).toBe(false);

    expect(dateStringSchema.safeParse('2028-02-29').success).toBe(true);
    expect(dateStringSchema.safeParse('2027-02-30').success).toBe(false);
    expect(dateStringSchema.safeParse('2027-99-99').success).toBe(false);
    expect(timeStringSchema.safeParse('23:59').success).toBe(true);
    expect(timeStringSchema.safeParse('25:00').success).toBe(false);
    expect(timeStringSchema.safeParse('99:99').success).toBe(false);
  });
});
