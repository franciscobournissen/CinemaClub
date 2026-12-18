import { isSeatDisabled, roomCapacity } from './room-capacity';

describe('room-capacity', () => {
  it('subtracts disabled seats from rows*cols', () => {
    expect(roomCapacity({ totalRows: 10, totalCols: 10, disabledSeats: [] })).toBe(100);
    expect(roomCapacity({ totalRows: 10, totalCols: 10, disabledSeats: [{ rowNumber: 1, colNumber: 1 }, { rowNumber: 10, colNumber: 10 }] })).toBe(98);
  });

  it('treats a missing list as empty', () => {
    expect(roomCapacity({ totalRows: 2, totalCols: 3 })).toBe(6);
    expect(isSeatDisabled({} as never, 1, 1)).toBe(false);
  });

  it('detects disabled seats by row and column', () => {
    const room = { disabledSeats: [{ rowNumber: 1, colNumber: 2 }] };
    expect(isSeatDisabled(room, 1, 2)).toBe(true);
    expect(isSeatDisabled(room, 2, 1)).toBe(false);
  });
});
