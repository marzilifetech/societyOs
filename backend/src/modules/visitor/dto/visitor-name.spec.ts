/**
 * A visitor invite needs a name. The API accepted a blank one, and the pass
 * was created nameless (the guard saw nobody's name).
 *
 * What would make this fail: a blank or spaces-only name accepted again; a
 * real name refused or kept with its padding.
 */
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';

import { CreateVisitorDto } from './visitor.dto';

async function check(name: unknown) {
  const dto = plainToInstance(CreateVisitorDto, { name });
  const errors = await validate(dto);
  return { dto, nameErrors: errors.filter((e) => e.property === 'name') };
}

it('refuses a blank or spaces-only name', async () => {
  expect((await check('')).nameErrors).toHaveLength(1);
  expect((await check('   ')).nameErrors).toHaveLength(1);
});

it('accepts a real name, trimmed', async () => {
  const { dto, nameErrors } = await check('  Ravi Kumar ');
  expect(nameErrors).toHaveLength(0);
  expect(dto.name).toBe('Ravi Kumar');
});
