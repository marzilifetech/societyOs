/**
 * Canteen records are reached by id, and the tenant extension does not scope a
 * lookup by id (`findUnique`, `update`, `delete`). A dish has no `societyId`
 * of its own at all — only through its menu — so nothing scoped it. With
 * another society's id a resident could read and rate that society's dishes
 * and order them, and an admin could read, edit, delete or move its menus and
 * dishes, read its pre-orders (with the resident's details) and change their
 * status, which also pushed that society's resident.
 *
 * What would make this fail: any of these lookups going back to an unscoped
 * `findUnique`, or `data: dto` passing a `menuId`/`societyId` through.
 */
import { BadRequestException, NotFoundException } from '@nestjs/common';

import { CanteenService } from './canteen.service';

type Menu = { id: string; societyId: string; date: Date; mealType: string };
type Dish = { id: string; menuId: string; name: string; price: number; isAvailable: boolean };
type Order = { id: string; societyId: string; residentId: string; status: string };

function fakeDb() {
  const menus: Menu[] = [
    { id: 'menu-A', societyId: 'soc-A', date: new Date('2026-12-07'), mealType: 'LUNCH' },
    { id: 'menu-B', societyId: 'soc-B', date: new Date('2026-12-07'), mealType: 'LUNCH' },
  ];
  const dishes: Dish[] = [
    { id: 'dish-A', menuId: 'menu-A', name: 'Dal rice', price: 60, isAvailable: true },
    { id: 'dish-B', menuId: 'menu-B', name: 'Idli', price: 30, isAvailable: true },
  ];
  const orders: Order[] = [
    { id: 'order-A', societyId: 'soc-A', residentId: 'res-A', status: 'PENDING' },
    { id: 'order-B', societyId: 'soc-B', residentId: 'res-B', status: 'PENDING' },
  ];
  const societyOf = (menuId: string) => menus.find((m) => m.id === menuId)?.societyId;

  const dishMatches = (d: Dish, where: any) =>
    (typeof where.id !== 'string' || d.id === where.id) &&
    (!where.id?.in || where.id.in.includes(d.id)) &&
    (where.isAvailable === undefined || d.isAvailable === where.isAvailable) &&
    (!where.menu?.societyId || societyOf(d.menuId) === where.menu.societyId);
  const withRelations = (d: Dish | undefined) =>
    d ? { ...d, menu: menus.find((m) => m.id === d.menuId), dishRatings: [] } : null;
  const byIdAndSociety = <T extends { id: string; societyId: string }>(rows: T[], where: any) =>
    rows.find((r) => r.id === where.id && (!where.societyId || r.societyId === where.societyId)) ??
    null;

  const prisma = {
    canteenDish: {
      // An id lookup sees every society, as Prisma's does.
      findUnique: jest.fn(async ({ where }: any) =>
        withRelations(dishes.find((d) => d.id === where.id)),
      ),
      findFirst: jest.fn(async ({ where }: any) =>
        withRelations(dishes.find((d) => dishMatches(d, where))),
      ),
      findMany: jest.fn(async ({ where }: any) => dishes.filter((d) => dishMatches(d, where))),
      create: jest.fn(async ({ data }: any) => ({ id: 'dish-new', ...data })),
      update: jest.fn(async ({ where, data }: any) => ({
        ...dishes.find((d) => d.id === where.id),
        ...data,
      })),
      delete: jest.fn(async ({ where }: any) => dishes.find((d) => d.id === where.id)),
      deleteMany: jest.fn(async () => ({ count: 0 })),
    },
    canteenMenu: {
      findUnique: jest.fn(async ({ where }: any) => menus.find((m) => m.id === where.id) ?? null),
      findUniqueOrThrow: jest.fn(async ({ where }: any) => {
        const m = menus.find((x) => x.id === where.id);
        if (!m) throw new Error('not found');
        return m;
      }),
      findFirst: jest.fn(async ({ where }: any) => byIdAndSociety(menus, where)),
      update: jest.fn(async ({ where, data }: any) => ({
        ...menus.find((m) => m.id === where.id),
        ...data,
        dishes: [],
      })),
      delete: jest.fn(async ({ where }: any) => menus.find((m) => m.id === where.id)),
    },
    canteenPreOrder: {
      findUnique: jest.fn(async ({ where }: any) => orders.find((o) => o.id === where.id) ?? null),
      findFirst: jest.fn(async ({ where }: any) => byIdAndSociety(orders, where)),
      update: jest.fn(async ({ where, data }: any) => ({
        ...orders.find((o) => o.id === where.id),
        ...data,
      })),
      create: jest.fn(async ({ data }: any) => ({ id: 'order-new', ...data })),
    },
    dishRating: {
      findMany: jest.fn(async () => []),
      upsert: jest.fn(async ({ create }: any) => ({ id: 'rating-1', ...create })),
    },
    resident: {
      findUnique: jest.fn(async ({ where }: any) =>
        where.userId === 'user-A' ? { id: 'res-A', userId: 'user-A', societyId: 'soc-A' } : null,
      ),
    },
  };
  const push = { send: jest.fn(async () => undefined) };
  return { prisma, push, svc: new CanteenService(prisma as any, push as any) };
}

describe('canteen records from another society', () => {
  it('a dish from another society cannot be opened', async () => {
    const { svc } = fakeDb();
    await expect(svc.getDish('dish-B', 'soc-A')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('a dish from another society cannot be rated', async () => {
    const { svc, prisma } = fakeDb();
    await expect(svc.rateDish('dish-B', 'user-A', { rating: 5 }, 'soc-A')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(prisma.dishRating.upsert).not.toHaveBeenCalled();
  });

  it('a dish from another society cannot be pre-ordered', async () => {
    const { svc, prisma } = fakeDb();
    await expect(
      svc.createPreOrder('user-A', 'soc-A', {
        items: [{ dishId: 'dish-B', quantity: 1 }],
        pickupAt: '2026-12-07T13:00:00.000Z',
      } as any),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.canteenPreOrder.create).not.toHaveBeenCalled();
  });

  it('an admin cannot open another society’s pre-order', async () => {
    const { svc } = fakeDb();
    await expect(svc.getPreOrder('order-B', 'admin-A', 'ADMIN', 'soc-A')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('an admin cannot change another society’s pre-order, and its resident is not pushed', async () => {
    const { svc, prisma, push } = fakeDb();
    await expect(
      svc.updatePreOrderStatus('order-B', { status: 'READY' } as any, 'soc-A'),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.canteenPreOrder.update).not.toHaveBeenCalled();
    expect(push.send).not.toHaveBeenCalled();
  });

  it('an admin cannot edit, delete or add dishes to another society’s menu', async () => {
    const { svc, prisma } = fakeDb();
    await expect(svc.updateMenu('menu-B', { mealType: 'DINNER' }, 'soc-A')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    await expect(svc.deleteMenu('menu-B', 'soc-A')).rejects.toBeInstanceOf(NotFoundException);
    await expect(
      svc.addDish('menu-B', { name: 'Upma', price: 40, isVeg: true }, 'soc-A'),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.canteenMenu.update).not.toHaveBeenCalled();
    expect(prisma.canteenMenu.delete).not.toHaveBeenCalled();
    expect(prisma.canteenDish.deleteMany).not.toHaveBeenCalled();
    expect(prisma.canteenDish.create).not.toHaveBeenCalled();
  });

  it('an admin cannot edit or delete another society’s dish', async () => {
    const { svc, prisma } = fakeDb();
    await expect(svc.updateDish('dish-B', { price: 1 }, 'soc-A')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    await expect(svc.deleteDish('dish-B', 'soc-A')).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.canteenDish.update).not.toHaveBeenCalled();
    expect(prisma.canteenDish.delete).not.toHaveBeenCalled();
  });

  it('an edit cannot move a menu or a dish into another society', async () => {
    const { svc, prisma } = fakeDb();
    await svc.updateMenu('menu-A', { mealType: 'DINNER', societyId: 'soc-B' }, 'soc-A');
    await svc.updateDish('dish-A', { price: 70, menuId: 'menu-B' }, 'soc-A');
    await svc.addDish(
      'menu-A',
      { name: 'Upma', price: 40, isVeg: true, menuId: 'menu-B' } as any,
      'soc-A',
    );

    expect(prisma.canteenMenu.update.mock.calls[0][0].data).toEqual({ mealType: 'DINNER' });
    expect(prisma.canteenDish.update.mock.calls[0][0].data).toEqual({ price: 70 });
    expect(prisma.canteenDish.create.mock.calls[0][0].data).toEqual({
      name: 'Upma',
      price: 40,
      isVeg: true,
      menuId: 'menu-A',
    });
  });
});

describe('canteen records from the caller’s own society', () => {
  it('a resident opens, rates and orders their own society’s dish', async () => {
    const { svc, prisma } = fakeDb();
    await expect(svc.getDish('dish-A', 'soc-A')).resolves.toMatchObject({
      id: 'dish-A',
      name: 'Dal rice',
    });
    await svc.rateDish('dish-A', 'user-A', { rating: 4 }, 'soc-A');
    expect(prisma.dishRating.upsert).toHaveBeenCalled();
    await svc.createPreOrder('user-A', 'soc-A', {
      items: [{ dishId: 'dish-A', quantity: 2 }],
      pickupAt: '2026-12-07T13:00:00.000Z',
    } as any);
    expect(prisma.canteenPreOrder.create.mock.calls[0][0].data).toMatchObject({
      societyId: 'soc-A',
      totalAmount: 120,
    });
  });

  it('an admin manages their own society’s orders, menus and dishes', async () => {
    const { svc, prisma, push } = fakeDb();
    await expect(svc.getPreOrder('order-A', 'admin-A', 'ADMIN', 'soc-A')).resolves.toMatchObject({
      id: 'order-A',
    });
    await svc.updatePreOrderStatus('order-A', { status: 'CONFIRMED' } as any, 'soc-A');
    expect(prisma.canteenPreOrder.update).toHaveBeenCalled();
    await svc.deleteDish('dish-A', 'soc-A');
    expect(prisma.canteenDish.delete).toHaveBeenCalledWith({ where: { id: 'dish-A' } });
    await svc.deleteMenu('menu-A', 'soc-A');
    expect(prisma.canteenMenu.delete).toHaveBeenCalledWith({ where: { id: 'menu-A' } });
    expect(push.send).not.toHaveBeenCalled();
  });
});
