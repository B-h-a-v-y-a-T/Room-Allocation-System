export type RoomType = 'lecture' | 'lab' | 'seminar' | 'stall' | 'corridor';
export type RoomStatus = 'available' | 'occupied' | 'maintenance';

export interface Room {
  id: string;
  number: string;
  name?: string;
  type: RoomType;
  capacity: number;
  status: RoomStatus;
  wing: 'A' | 'B';
  floor: number;
}

const FLOOR3_RIGHT_WING_NAMES = [
  'Seminar Hall',
  'CR 31',
  'CR 32',
  'System Design Lab',
  'Robotics Lab',
  'AI Lab',
  'BEE Lab',
  'ICB Lab',
  'Blockchain Lab',
  'Cybersec Lab',
  'Software Project Lab',
  'Information Management Lab',
  'CR 33',
  'CR 34',
] as const;

const LAB_NAME_POOL = [
  'ML Lab',
  'DS Lab',
  'Big Data Lab',
  'DL Lab',
  'Cloud Lab',
  'IoT Lab',
  'NLP Lab',
  'Vision Lab',
] as const;

const CANTEEN_STALLS = ['Canteen Stall 1', 'Canteen Stall 2'] as const;

function inferTypeFromName(name: string): RoomType {
  const lower = name.toLowerCase();
  if (lower.includes('seminar')) return 'seminar';
  if (lower.includes('lab')) return 'lab';
  if (lower.includes('stall')) return 'stall';
  if (lower.includes('corridor')) return 'corridor';
  return 'lecture';
}

function inferCapacity(type: RoomType) {
  if (type === 'lab') return 32;
  if (type === 'seminar') return 80;
  if (type === 'stall') return 4;
  if (type === 'corridor') return 20;
  return 62;
}

function roomNumberFromSlot(floor: number, slot: number) {
  return String(floor * 10 + slot);
}

const generateRooms = (): Room[] => {
  const rooms: Room[] = [];
  const floors = 6;
  const wings = ['A', 'B'] as const;

  for (let floor = 1; floor <= floors; floor++) {
    const defaultRoomsPerWing = floor === 1 ? 3 : 5;

    for (const wing of wings) {
      const customWingNames = floor === 3 && wing === 'B' ? FLOOR3_RIGHT_WING_NAMES : null;
      const wingBaseSlot = wing === 'A' ? 1 : defaultRoomsPerWing + 1;

      if (customWingNames) {
        for (let i = 0; i < customWingNames.length; i++) {
          const name = customWingNames[i];
          const type = inferTypeFromName(name);
          const statusSeed = (floor * 9 + i * 2 + 3) % 12;
          const status: RoomStatus = statusSeed === 11 ? 'maintenance' : 'available';

          rooms.push({
            id: `${floor}${wing}-${i + 1}`,
            number: roomNumberFromSlot(floor, 5 + i + 1),
            name,
            type,
            capacity: inferCapacity(type),
            status,
            wing,
            floor,
          });
        }
        continue;
      }

      for (let i = 1; i <= defaultRoomsPerWing; i++) {
        const isLab = (i % 2 === 0 && wing === 'B') || i === 5;
        const type: RoomType = isLab ? 'lab' : 'lecture';
        const statusSeed = (floor * 7 + i * 3 + (wing === 'A' ? 1 : 2)) % 12;
        const status: RoomStatus = statusSeed === 10 ? 'maintenance' : 'available';
        const slot = wingBaseSlot + i - 1;
        const number = roomNumberFromSlot(floor, slot);

        const name =
          type === 'lab'
            ? LAB_NAME_POOL[(floor + i + (wing === 'A' ? 1 : 3)) % LAB_NAME_POOL.length]
            : `CR ${number}`;

        rooms.push({
          id: `${floor}${wing}-${i}`,
          number,
          name,
          type,
          capacity: inferCapacity(type),
          status,
          wing,
          floor,
        });
      }
    }

    // Add one floor stall per floor.
    rooms.push({
      id: `${floor}-stall`,
      number: `ST-${floor}01`,
      name: `Floor ${floor} Stall`,
      type: 'stall',
      capacity: inferCapacity('stall'),
      status: 'available',
      wing: 'A',
      floor,
    });

    // Add two bookable corridors, one per wing.
    rooms.push({
      id: `${floor}-corridor-A`,
      number: `CRD-${floor}A`,
      name: `Wing A Corridor`,
      type: 'corridor',
      capacity: inferCapacity('corridor'),
      status: 'available',
      wing: 'A',
      floor,
    });
    rooms.push({
      id: `${floor}-corridor-B`,
      number: `CRD-${floor}B`,
      name: `Wing B Corridor`,
      type: 'corridor',
      capacity: inferCapacity('corridor'),
      status: 'available',
      wing: 'B',
      floor,
    });
  }

  // Add two dedicated canteen stalls in a separate shared area.
  CANTEEN_STALLS.forEach((name, index) => {
    rooms.push({
      id: `canteen-stall-${index + 1}`,
      number: `CST-${index + 1}`,
      name,
      type: 'stall',
      capacity: inferCapacity('stall'),
      status: 'available',
      wing: index === 0 ? 'A' : 'B',
      floor: 1,
    });
  });

  return rooms;
};

export const MOCK_ROOMS = generateRooms();
