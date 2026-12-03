const NHL_PENALTIES: Record<string, string> = {
  hooking: 'Koukkaaminen',
  tripping: 'Kampitus',
  interference: 'Estäminen',
  embellishment: 'Filmaus',
  slashing: 'Mailasta lyöminen',
  'too-many-men-on-the-ice': 'Liian monta pelaajaa',
  roughing: 'Rähinöinti',
  holding: 'Kiinnipitäminen',
  'high-sticking': 'Korkea maila',
  'cross-checking': 'Poikittaismaila',
  boarding: 'Lautailu',
  'delaying-the-game': 'Pelin viivyttäminen',
  'unsportsmanlike-conduct': 'Epäurheilijamainen käytös',
  fighting: 'Tappelu',
  elbowing: 'Kyynärpäätaklaus',
  charging: 'Ryntäys',
  'holding-the-stick': 'Mailasta kiinnipitäminen',
  'kneeing': 'Polvitaklaus',
  'goalie-interference': 'Maalivahdin estäminen',
  'delay-of-game': 'Pelin viivyttäminen',
};

export function nhlPenaltyReason(descKey: unknown, fallback?: unknown): string {
  const key = typeof descKey === 'string' ? descKey : '';
  if (key && NHL_PENALTIES[key]) return NHL_PENALTIES[key];
  if (typeof fallback === 'string' && fallback.trim()) return fallback.trim();
  if (!key) return 'Jäähy';
  return key
    .split('-')
    .map((part) => (part ? part.charAt(0).toUpperCase() + part.slice(1) : part))
    .join(' ');
}
