import { useWindowDimensions } from 'react-native';

export const PAGE_PADDING = 16;

/** Width available for page content, following rotation. Wider cap in landscape so tables can show more columns. */
export function useContentWidth(maxPortrait = 720, maxLandscape = 1100) {
  const { width, height } = useWindowDimensions();
  const landscape = width > height;
  const max = landscape ? maxLandscape : maxPortrait;
  return { width: Math.min(width, max) - PAGE_PADDING * 2, max, landscape };
}
