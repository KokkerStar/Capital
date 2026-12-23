export type PluralForms = {
  one: string;
  few: string;
  many: string;
};

const plRules = new Intl.PluralRules('pl-PL');

export function pluralPl(count: number, forms: PluralForms): string {
  const category = plRules.select(count);
  const form = category === 'one' ? forms.one : category === 'few' ? forms.few : forms.many;
  return `${count} ${form}`;
}
