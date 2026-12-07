/**
 * The BCP 47 tag for an app language: en-IN, hi-IN… Before i18n has a
 * language, en-IN, because `undefined-IN` makes every toLocale* call throw.
 */
export function localeTag(lang: string | undefined): string {
  return !lang || lang === 'en' ? 'en-IN' : `${lang}-IN`;
}
