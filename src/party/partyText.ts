export function memberSummary(
  member: { className: string; player: string },
  playedBy: (player: string) => string,
  separator: string,
): string {
  return [member.className, member.player === '' ? '' : playedBy(member.player)]
    .filter((part) => part !== '')
    .join(separator);
}
