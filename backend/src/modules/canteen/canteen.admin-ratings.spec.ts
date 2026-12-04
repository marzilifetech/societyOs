/**
 * Admin → Canteen → Dish Ratings always said "No ratings yet": the page lists
 * one row per dish (name, meal, average, number of reviews), but the endpoint
 * returned a page of individual ratings ({ items, total, avg, distribution }),
 * so `.length` on it was undefined. It now returns the per-dish rows.
 *
 * What would make this fail: the per-dish shape drifting from what the page
 * reads, ratings from another society's dishes appearing, or the date filter
 * being dropped.
 */
import { CanteenService } from './canteen.service';

it('returns one row per rated dish: name, meal, average and review count, most-reviewed first', async () => {
  const groupBy = jest.fn().mockResolvedValue([
    { dishId: 'd-1', _avg: { rating: '4.333' }, _count: { _all: 3 } },
    { dishId: 'd-2', _avg: { rating: '3.5' }, _count: { _all: 8 } },
  ]);
  const findMany = jest.fn().mockResolvedValue([
    { id: 'd-1', name: 'Poha', menu: { mealType: 'BREAKFAST' } },
    { id: 'd-2', name: 'Dal Rice', menu: { mealType: 'LUNCH' } },
  ]);
  const prisma = { dishRating: { groupBy }, canteenDish: { findMany } };
  const svc = new CanteenService(prisma as any, {} as any);

  const rows = await svc.listAdminDishRatings('society-1', { from: '2026-12-01' });

  expect(rows).toEqual([
    { dishId: 'd-2', dishName: 'Dal Rice', mealType: 'LUNCH', avgRating: 3.5, reviewCount: 8 },
    { dishId: 'd-1', dishName: 'Poha', mealType: 'BREAKFAST', avgRating: 4.3, reviewCount: 3 },
  ]);
  expect(groupBy.mock.calls[0][0].where).toEqual(
    expect.objectContaining({
      dish: { menu: { societyId: 'society-1' } },
      createdAt: { gte: new Date('2026-12-01') },
    }),
  );
});

it('is an empty list when nothing is rated', async () => {
  const prisma = {
    dishRating: { groupBy: jest.fn().mockResolvedValue([]) },
    canteenDish: { findMany: jest.fn() },
  };
  const svc = new CanteenService(prisma as any, {} as any);
  await expect(svc.listAdminDishRatings('society-1', {})).resolves.toEqual([]);
  expect(prisma.canteenDish.findMany).not.toHaveBeenCalled();
});
