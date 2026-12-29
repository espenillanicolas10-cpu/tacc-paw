import { describe, expect, it } from 'vitest';
import { healthResponseSchema } from '@paw/shared';
import { GET as getHealth } from '@/app/health/route';
import { GET as getApiHealth } from '@/app/api/v1/health/route';

describe('Health endpoint integration', () => {
  const endpoints = [
    { name: '/health', url: 'http://localhost/health', handler: getHealth },
    {
      name: '/api/v1/health',
      url: 'http://localhost/api/v1/health',
      handler: getApiHealth,
    },
  ];

  for (const endpoint of endpoints) {
    it(`${endpoint.name} returns 200 with valid @paw/shared envelope and x-request-id`, async () => {
      const response = await endpoint.handler(new Request(endpoint.url));

      expect(response.status).toBe(200);
      expect(response.headers.get('content-type')).toContain(
        'application/json',
      );

      const headerReqId = response.headers.get('x-request-id');
      expect(headerReqId).toBeTruthy();

      const body: unknown = await response.json();
      const parsed = healthResponseSchema.parse(body);

      expect(parsed.ok).toBe(true);
      expect(parsed.data.status).toBe('ok');
      expect(parsed.data.service).toBe('paw-web');
      expect(parsed.meta.requestId).toBe(headerReqId);
    });

    it(`${endpoint.name} echoes incoming x-request-id header`, async () => {
      const customId = 'req_custom123456';
      const response = await endpoint.handler(
        new Request(endpoint.url, {
          headers: { 'x-request-id': customId },
        }),
      );

      expect(response.status).toBe(200);
      expect(response.headers.get('x-request-id')).toBe(customId);

      const body: unknown = await response.json();
      const parsed = healthResponseSchema.parse(body);
      expect(parsed.meta.requestId).toBe(customId);
    });
  }

  it('replaces unsafe incoming x-request-id header with a generated req_* ID (L1)', async () => {
    const unsafe = 'bad id "injected"';
    const response = await getApiHealth(
      new Request('http://localhost/api/v1/health', {
        headers: { 'x-request-id': unsafe },
      }),
    );

    expect(response.status).toBe(200);
    const echoed = response.headers.get('x-request-id');
    expect(echoed).not.toBe(unsafe);
    expect(echoed).toMatch(/^req_[a-f0-9]{12}$/);
  });
});
