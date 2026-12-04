/**
 * The notice routes record who posted: the signed-in admin's id, from the
 * token — never from the request body, so nobody can post as someone else.
 * What would make this fail: the controller dropping `user.sub` on the way to
 * the service (notices would go back to having no author).
 */
import { NoticeController } from './notice.controller';
import type { NoticeService } from './notice.service';
import type { JwtPayload } from '../../common/decorators/current-user.decorator';

const admin = { sub: 'admin-1' } as JwtPayload;

it('a posted notice records the signed-in admin as its author', () => {
  const service = { createNotice: jest.fn() } as unknown as NoticeService;
  const dto = { title: 'Water', body: 'Off on Sunday', category: 'GENERAL' } as any;
  new NoticeController(service).createNotice('society-1', dto, admin);
  expect(service.createNotice).toHaveBeenCalledWith('society-1', dto, 'admin-1');
});

it('an emergency broadcast records the signed-in admin as its author', () => {
  const service = { broadcastEmergency: jest.fn() } as unknown as NoticeService;
  const dto = { title: 'Fire', message: 'Evacuate', severity: 'EMERGENCY' } as any;
  new NoticeController(service).broadcastEmergency('society-1', dto, admin);
  expect(service.broadcastEmergency).toHaveBeenCalledWith('society-1', dto, 'admin-1');
});
