import type { HubEvent } from './types';

const hubBaseUrl = (process.env.EVENT_HUB_URL ?? 'http://localhost:3000').replace(
  /\/$/,
  '',
);
const timeoutMs = 1500;

export function sendHubEvent(event: HubEvent): void {
  const delivery = fetch(`${hubBaseUrl}/events`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(event),
    signal: AbortSignal.timeout(timeoutMs),
  }).then(async (response) => {
    if (!response.ok) {
      const body = await response.text();
      throw new Error(`Event Manager respondió ${response.status}: ${body}`);
    }
  });

  void delivery.catch((error: unknown) => {
    console.error(
      `[audit] No se pudo enviar ${event.action} ${event.entity}:`,
      error instanceof Error ? error.message : String(error),
    );
  });
}
