/**
 * Post a text message to Slack via Incoming Webhook.
 * No-ops (returns false) when SLACK_WEBHOOK_URL is unset.
 */
export async function sendSlackMessage(text: string): Promise<boolean> {
  const webhookUrl = process.env.SLACK_WEBHOOK_URL?.trim();
  if (!webhookUrl) {
    console.warn('[slack] SLACK_WEBHOOK_URL is not set — skipping');
    return false;
  }

  const res = await fetch(webhookUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text }),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    console.error('[slack] webhook failed', res.status, body.slice(0, 200));
    return false;
  }

  return true;
}
