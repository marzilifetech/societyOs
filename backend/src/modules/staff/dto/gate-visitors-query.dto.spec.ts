/**
 * GET /staff/visitors' query, validated by the global ValidationPipe
 * (whitelist + forbidNonWhitelisted). What would make these fail: an unknown
 * view reaching the service (which would then fall back to an unfiltered
 * list); the approvalStatus filter installed builds send being refused.
 */
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';

import { GateVisitorsQueryDto } from './staff.dto';

const errors = (q: Record<string, unknown>) =>
  validateSync(plainToInstance(GateVisitorsQueryDto, q), {
    whitelist: true,
    forbidNonWhitelisted: true,
  });

describe('GateVisitorsQueryDto', () => {
  it.each(['inside', 'today', 'expected'])('accepts view=%s', (view) => {
    expect(errors({ view })).toHaveLength(0);
  });

  it('accepts no query at all, and the approvalStatus filter installed builds send', () => {
    expect(errors({})).toHaveLength(0);
    expect(errors({ approvalStatus: 'PENDING' })).toHaveLength(0);
  });

  it('an invalid view → 400', () => {
    expect(errors({ view: 'outside' })[0]?.property).toBe('view');
    expect(errors({ view: '' })[0]?.property).toBe('view');
  });

  it('an unknown query field is refused', () => {
    expect(errors({ societyId: 'soc-2' })[0]?.property).toBe('societyId');
  });
});
