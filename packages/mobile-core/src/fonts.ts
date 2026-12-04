/**
 * The brand fonts, for `useFonts(BRAND_FONTS)` at each app's root.
 *
 * Bricolage Grotesque, five static files: React Native cannot synthesise a
 * weight from one file, so each weight is its own family, and the family
 * names are the keys here — the same names `@marzi/tokens` uses
 * (`BRICOLAGE`, `fontForWeight`, the NativeWind font classes). 200 and 300
 * exist but are not loaded: thin strokes fail this audience.
 *
 * Indic scripts keep the system face (Bricolage has no Devanagari, Kannada,
 * Tamil or Telugu glyphs); ui-native's Text switches by language.
 */
import {
  BricolageGrotesque_400Regular,
  BricolageGrotesque_500Medium,
  BricolageGrotesque_600SemiBold,
  BricolageGrotesque_700Bold,
  BricolageGrotesque_800ExtraBold,
} from '@expo-google-fonts/bricolage-grotesque';

export const BRAND_FONTS = {
  BricolageGrotesque_400Regular,
  BricolageGrotesque_500Medium,
  BricolageGrotesque_600SemiBold,
  BricolageGrotesque_700Bold,
  BricolageGrotesque_800ExtraBold,
};
