import { blend, buildTheme, parsePalette } from '../src/theme';

const tones = (hex: string) =>
  Object.fromEntries(
    ['0', '10', '50', '100', '200', '300', '400', '500', '600', '700', '800', '900', '1000'].map(
      t => [t, hex],
    ),
  );

const palette = {
  accent1: { ...tones('#3355AA'), '600': '#3355AA', '200': '#AABBFF' },
  accent2: tones('#556677'),
  accent3: tones('#775566'),
  neutral1: { ...tones('#222222'), '10': '#FAFAFA', '900': '#1A1A1A' },
  neutral2: tones('#444444'),
};

describe('theme', () => {
  it('ignores missing or broken palettes', () => {
    expect(parsePalette('')).toBeNull();
    expect(parsePalette('not json')).toBeNull();
    expect(parsePalette('{"accent1":{}}')).toBeNull();
  });

  it('maps wallpaper tones to Material 3 roles', () => {
    const parsed = parsePalette(JSON.stringify(palette));
    expect(parsed).not.toBeNull();
    const light = buildTheme(parsed, false);
    const dark = buildTheme(parsed, true);
    expect(light.colors.primary).toBe('#3355AA');
    expect(light.colors.surface).toBe('#FAFAFA');
    expect(dark.colors.primary).toBe('#AABBFF');
    expect(dark.colors.surface).toBe('#1A1A1A');
    expect(dark.dark).toBe(true);
  });

  it('falls back to the Material baseline', () => {
    expect(buildTheme(null, false).colors.primary).toBeTruthy();
  });

  it('blends colours', () => {
    expect(blend('#000000', '#FFFFFF', 0.5)).toBe('rgb(128, 128, 128)');
  });
});
