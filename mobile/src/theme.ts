export const theme = {
  bg: '#07090C',
  card: '#121820',
  cardLive: '#1B1412',
  line: '#243041',
  text: '#F4F7FB',
  muted: '#9AA6B8',
  faint: '#6C7A8D',
  live: '#FF4B3A',
  ice: '#8FD3FF',
  gold: '#E6C15A',
  green: '#3DDC97',
  pill: '#1B2531',
  rowAlt: '#0D1218',
  header: '#0F151C',
  danger: '#FF8D84',
};

export const space = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
};

export const hit = 44;

export const type = {
  title: { color: theme.text, fontSize: 28, fontWeight: '700' as const, letterSpacing: -0.5 },
  section: {
    color: theme.muted,
    fontSize: 12,
    fontWeight: '700' as const,
    letterSpacing: 0.8,
    textTransform: 'uppercase' as const,
  },
  body: { color: theme.text, fontSize: 16, fontWeight: '600' as const },
  meta: { color: theme.muted, fontSize: 13, fontWeight: '600' as const },
  score: {
    color: theme.text,
    fontSize: 20,
    fontWeight: '700' as const,
    fontVariant: ['tabular-nums' as const],
    minWidth: 22,
    textAlign: 'right' as const,
  },
};
