/** Synthetic response from the local gateway fixture. No real credentials or messages. */
export function inferenceReceipt(body: string) {
  return {
    policy_version: 'inference-policy.r5.v1', verification: 'verified',
    request_id: JSON.parse(body).request_ref, app_project: 'openpride-dev.run',
    model: 'claude-haiku-5-5', provider: 'anthropic', effort: 'low', tier: 1,
    usage: { input_tokens: 10, output_tokens: 5 },
  };
}
