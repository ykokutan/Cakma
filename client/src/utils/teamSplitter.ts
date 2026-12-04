export interface SplitTeamGroup {
  id: string;
  teamName: string;
  colorClass: string;
  members: string[];
}

const TEAM_PALETTES = [
  { teamName: 'Mavi Takım', colorClass: 'border-sky-400/40 bg-sky-500/10 text-sky-200' },
  { teamName: 'Kırmızı Takım', colorClass: 'border-rose-400/40 bg-rose-500/10 text-rose-200' },
  { teamName: 'Zümrüt Takım', colorClass: 'border-emerald-400/40 bg-emerald-500/10 text-emerald-200' },
  { teamName: 'Altın Takım', colorClass: 'border-amber-400/40 bg-amber-500/10 text-amber-200' },
];

export function splitIntoBalancedTeams(
  participantNames: string[],
  teamCount: number,
  rng: () => number = Math.random
): SplitTeamGroup[] {
  const unique = Array.from(
    new Set(participantNames.map((n) => String(n || '').trim()).filter(Boolean))
  );
  const clampedTeams = Math.max(2, Math.min(4, Math.floor(teamCount || 2)));
  const pool = [...unique];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = pool[i];
    pool[i] = pool[j];
    pool[j] = tmp;
  }

  const teams: SplitTeamGroup[] = Array.from({ length: clampedTeams }, (_, idx) => ({
    id: `team-${idx + 1}`,
    teamName: TEAM_PALETTES[idx].teamName,
    colorClass: TEAM_PALETTES[idx].colorClass,
    members: [],
  }));

  pool.forEach((name, idx) => {
    teams[idx % clampedTeams].members.push(name);
  });

  return teams;
}

export function formatTeamSplitMarkdown(teams: SplitTeamGroup[]): string {
  const lines = teams.map(
    (team) => `- **${team.teamName}:** ${team.members.length > 0 ? team.members.join(', ') : '_(Boş)_'}`
  );
  return `⚔️ **Takım Dağılımı**\n${lines.join('\n')}`;
}
