// Host supplies its authenticated current roster. Unknown members stay visible
// with knowledgeStatus=pending; role metadata never fabricates expert knowledge.
export function reconcileRoster(registry, members = []) {
  const owners = registry.owners.map(owner => ({ ...owner, activity: 'not-observed' }));
  const byId = new Map(owners.flatMap(owner => [[owner.id, owner], ...(owner.aliases ?? []).map(alias => [alias, owner])]));
  for (const member of members) {
    const input = member.name ?? member.id;
    if (typeof input !== 'string') throw new Error('Runtime member requires a stable safe name');
    let owner = byId.get(input) ?? owners.find(item => item.displayName === input);
    if (!owner && !/^[a-z0-9][a-z0-9-]{1,63}$/.test(input)) throw new Error('New runtime member requires a stable safe canonical name');
    if (!owner) {
      owner = { id: input, kind: 'position', displayName: member.displayName ?? input, role: member.role ?? '未提供', aliases: [], domain: [member.role ?? '专业知识待核'], scenes: ['dispatch:pending'], capabilities: [], boundaries: [], sources: [], routing: { status: 'pending', owns: [], handoffTo: [], notFor: ['来源未核前不声称专业能力'] }, knowledgeStatus: 'pending' };
      owners.push(owner); byId.set(input, owner);
    }
    owner.activity = member.activity ?? 'unknown';
    owner.runtimeId = member.id ?? input;
  }
  return { ...registry, owners, byId, positions: owners.filter(owner => owner.kind === 'position').map(owner => owner.id) };
}
