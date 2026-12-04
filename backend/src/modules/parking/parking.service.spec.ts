/**
 * Admin → Parking → Slots: "Assigned resident", "Flat" and "Vehicle" were
 * always "—". The slots list returned `assignedResident` with the flat number
 * alone (no block) and no vehicle, and included each resident's whole user
 * record. What would make this fail: the flat losing its block, the vehicle
 * missing, or the whole user record coming back.
 */
import { ParkingService } from './parking.service';

it('each allotted slot carries its resident’s name, full flat and active vehicles', async () => {
  const prisma = {
    parkingSlot: {
      findMany: jest.fn().mockResolvedValue([
        {
          id: 's-1',
          slotNumber: 'P-12',
          type: 'OWNED',
          isOccupied: true,
          residents: [
            {
              id: 'r-1',
              user: { name: 'Asha Rao' },
              flat: { block: 'A', number: '101' },
              vehicles: [{ plateNumber: 'KA01AB1234' }, { plateNumber: 'KA02CD5678' }],
            },
          ],
        },
        { id: 's-2', slotNumber: 'P-13', type: 'OWNED', isOccupied: false, residents: [] },
      ]),
    },
  };
  const slots = await new ParkingService(prisma as any).getAllSlots('society-1');

  expect(slots).toEqual([
    {
      id: 's-1',
      slotNumber: 'P-12',
      type: 'OWNED',
      isOccupied: true,
      assignedResident: { id: 'r-1', name: 'Asha Rao', flat: { block: 'A', number: '101' } },
      vehicleNo: 'KA01AB1234, KA02CD5678',
    },
    {
      id: 's-2',
      slotNumber: 'P-13',
      type: 'OWNED',
      isOccupied: false,
      assignedResident: null,
      vehicleNo: null,
    },
  ]);
  const { include } = prisma.parkingSlot.findMany.mock.calls[0][0];
  expect(include.residents.select.user).toEqual({ select: { name: true } });
});
