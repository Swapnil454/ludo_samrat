export const COLORS = {
  bg: '#081024',
  bgDeep: '#050A18',
  surface: '#111E3C',
  surfaceElevated: '#182A52',
  surfaceGlass: 'rgba(10, 18, 40, 0.86)',
  border: '#2A4070',
  borderLight: 'rgba(255, 255, 255, 0.14)',

  gold: '#F7C443',
  goldBright: '#FFE07A',
  goldDark: '#B87F12',
  goldGlow: 'rgba(247, 196, 67, 0.22)',

  royalRuby: '#D93B4E',
  royalEmerald: '#18A873',
  royalSapphire: '#2563EB',
  royalViolet: '#7C3AED',

  text: '#F7F9FF',
  textMuted: '#9AB0D6',
  success: '#2EE58D',
  danger: '#FF5A5F',
  warning: '#FFB020',

  seatRed: '#E5484D',
  seatGreen: '#2CB67D',
  seatYellow: '#F4C430',
  seatBlue: '#3B82F6',

  boardWood: '#202B42',
  boardCell: '#EEF2F9',
  boardSafe: '#DBEAFE',
  boardCenter: '#111827',
} as const;

export function seatHex(seat: number): string {
  switch (seat) {
    case 0:
      return COLORS.seatRed;
    case 1:
      return COLORS.seatGreen;
    case 2:
      return COLORS.seatYellow;
    case 3:
      return COLORS.seatBlue;
    default:
      return COLORS.textMuted;
  }
}

export const SPACING = {
  xs: 6,
  sm: 10,
  md: 16,
  lg: 24,
  xl: 32,
} as const;

export const RADIUS = {
  sm: 10,
  md: 14,
  lg: 20,
  xl: 26,
  pill: 999,
} as const;
