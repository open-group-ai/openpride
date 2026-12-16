export function planLinks(id: unknown) {
  if (typeof id !== 'string' || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id)) return null;
  const plan = `/me/plans/${id}`;
  return { plan, decision: plan + '#decide-h', alerts: plan + '#alerts-h', calendar: `/api/v1/plans/${id}/calendar.ics` };
}
