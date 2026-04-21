import { useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Building2,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock3,
  FlaskConical,
  Layers3,
  MapPin,
  MoveRight,
  Search,
  Sparkles,
  Users,
} from 'lucide-react';
import { MOCK_ROOMS } from './mockData';
import type { Room, RoomType } from './mockData';
import landingImage from '../djsce_image.webp';
import { CalendarView } from './CalendarView';

type ViewState = 'floors' | 'rooms' | 'calendar';
type WingFilter = 'all' | 'A' | 'B';
type SortMode = 'availability' | 'name' | 'capacity';
type DiscoveryMode = 'floor' | 'timeslot';
type BookingSpace = 'floor' | 'stall' | 'corridor';

type AvailabilityState = 'available' | 'occupied' | 'maintenance';

export interface BookingEntry {
  id: string;
  roomId: string;
  roomName: string;
  floor: number;
  wing: 'A' | 'B';
  type: RoomType;
  startAt: string;
  endAt: string;
  dateLabel: string;
  rangeLabel: string;
  eventName: string;
  eventNote: string;
  createdAt: string;
}

interface RoomAvailability {
  status: AvailabilityState;
  reason?: string;
}

interface UiToast {
  id: string;
  message: string;
}

const FLOOR_ORDER = [1, 2, 3, 4, 5, 6];
const START_HOURS = [8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19];
const DURATION_OPTIONS = [1, 2, 3, 4, 6, 8, 12, 24, 48];
// const WEEK_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const STATUS_LABEL: Record<AvailabilityState, string> = {
  available: 'Available',
  occupied: 'Booked',
  maintenance: 'Maintenance',
};

function toDateInputValue(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function formatHour(hour24: number) {
  const suffix = hour24 >= 12 ? 'PM' : 'AM';
  const normalized = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return `${normalized}:00 ${suffix}`;
}

function formatRange(startAt: Date, endAt: Date) {
  return `${startAt.toLocaleString([], {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })} - ${endAt.toLocaleString([], {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })}`;
}

function buildDateTime(dateValue: string, hour: number) {
  const date = new Date(`${dateValue}T00:00:00`);
  date.setHours(hour, 0, 0, 0);
  return date;
}

function rangesOverlap(aStart: Date, aEnd: Date, bStart: Date, bEnd: Date) {
  return aStart.getTime() < bEnd.getTime() && bStart.getTime() < aEnd.getTime();
}

function createMonthGrid(monthCursor: Date) {
  const year = monthCursor.getFullYear();
  const month = monthCursor.getMonth();
  const firstDayIndex = (new Date(year, month, 1).getDay() + 6) % 7; // Monday=0
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const daysInPrevMonth = new Date(year, month, 0).getDate();

  const cells: Array<{ key: string; date: string; day: number; inCurrentMonth: boolean }> = [];

  for (let index = 0; index < firstDayIndex; index += 1) {
    const prevDay = daysInPrevMonth - firstDayIndex + index + 1;
    cells.push({ key: `pad-start-${index}`, date: '', day: prevDay, inCurrentMonth: false });
  }

  for (let day = 1; day <= daysInMonth; day += 1) {
    const date = toDateInputValue(new Date(year, month, day));
    cells.push({ key: date, date, day, inCurrentMonth: true });
  }

  let nextDay = 1;
  while (cells.length % 7 !== 0) {
    const index = cells.length;
    cells.push({ key: `pad-end-${index}`, date: '', day: nextDay, inCurrentMonth: false });
    nextDay++;
  }

  return cells;
}

function pseudoPatternConflict(room: Room, startAt: Date, endAt: Date) {
  const daySeed = Number(toDateInputValue(startAt).replaceAll('-', ''));
  const roomSeed = room.id.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0);
  const cycle = (daySeed + roomSeed) % 11;

  // Keep some deterministic blocked slots, but make availability a bit better.
  if (cycle <= 2) {
    return false;
  }

  const busyStartA = new Date(startAt);
  busyStartA.setHours((cycle % 6) + 9, 0, 0, 0);
  const busyEndA = new Date(busyStartA);
  busyEndA.setHours(busyStartA.getHours() + 2);

  const busyStartB = new Date(startAt);
  busyStartB.setHours((cycle % 4) + 14, 0, 0, 0);
  const busyEndB = new Date(busyStartB);
  busyEndB.setHours(busyStartB.getHours() + 3);

  return (
    rangesOverlap(startAt, endAt, busyStartA, busyEndA) ||
    rangesOverlap(startAt, endAt, busyStartB, busyEndB)
  );
}

function getRoomAvailability(
  room: Room,
  bookings: BookingEntry[],
  selectedDate: string,
  selectedStartHour: number,
  selectedDuration: number,
): RoomAvailability {
  if (room.status === 'maintenance') {
    return { status: 'maintenance', reason: 'Room is under maintenance.' };
  }

  const startAt = buildDateTime(selectedDate, selectedStartHour);
  const endAt = new Date(startAt);
  endAt.setHours(endAt.getHours() + selectedDuration);

  if (pseudoPatternConflict(room, startAt, endAt)) {
    return { status: 'occupied', reason: 'Room is occupied in scheduled baseline.' };
  }

  const hasConflict = bookings.some((booking) => {
    if (booking.roomId !== room.id) return false;
    const bookingStart = new Date(booking.startAt);
    const bookingEnd = new Date(booking.endAt);
    return rangesOverlap(startAt, endAt, bookingStart, bookingEnd);
  });

  if (hasConflict) {
    return { status: 'occupied', reason: 'Room already booked in this time range.' };
  }

  return { status: 'available' };
}

function isCanteenStall(room: Room) {
  return room.type === 'stall' && room.name?.toLowerCase().includes('canteen');
}

function App() {
  const today = useMemo(() => new Date(), []);
  const todayDate = useMemo(() => toDateInputValue(today), [today]);

  const [showLanding, setShowLanding] = useState(true);
  const [isBooting, setIsBooting] = useState(false);
  const [timelineOpen, setTimelineOpen] = useState(true);

  const [currentView, setCurrentView] = useState<ViewState>('floors');
  const [discoveryMode, setDiscoveryMode] = useState<DiscoveryMode>('floor');
  const [bookingSpace, setBookingSpace] = useState<BookingSpace>('floor');

  const [rooms] = useState<Room[]>(MOCK_ROOMS);
  const [selectedFloor, setSelectedFloor] = useState<number>(1);
  const [selectedWing, setSelectedWing] = useState<WingFilter>('all');
  const [filterType, setFilterType] = useState<RoomType | 'all'>('all');
  const [sortMode, setSortMode] = useState<SortMode>('availability');
  const [searchValue, setSearchValue] = useState('');

  const [selectedDate, setSelectedDate] = useState<string>(todayDate);
  const [selectedStartHour, setSelectedStartHour] = useState<number>(9);
  const [selectedDuration, setSelectedDuration] = useState<number>(12);
  const [calendarMonth, setCalendarMonth] = useState<Date>(
    () => new Date(today.getFullYear(), today.getMonth(), 1),
  );

  const [selectedRoom, setSelectedRoom] = useState<Room | null>(null);
  const [isBookingOpen, setIsBookingOpen] = useState(false);
  const [eventName, setEventName] = useState('');
  const [eventNote, setEventNote] = useState('');
  const [eventError, setEventError] = useState<string | null>(null);

  const [bookings, setBookings] = useState<BookingEntry[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [toasts, setToasts] = useState<UiToast[]>([]);

  const floorsSummary = useMemo(() => {
    return FLOOR_ORDER.map((floor) => {
      const floorRooms = rooms.filter((room) => room.floor === floor);

      const availableRooms = floorRooms.filter((room) => {
        const availability = getRoomAvailability(
          room,
          bookings,
          selectedDate,
          selectedStartHour,
          selectedDuration,
        );
        return availability.status === 'available';
      });

      const availableLabs = availableRooms.filter((room) => room.type === 'lab').length;
      const availableClassrooms = availableRooms.filter((room) => room.type === 'lecture').length;

      const requirementMet =
        availableLabs >= 1 && availableClassrooms >= 1;

      return {
        floor,
        total: floorRooms.length,
        available: availableRooms.length,
        occupied: floorRooms.length - availableRooms.length,
        availableLabs,
        availableClassrooms,
        requirementMet,
      };
    });
  }, [rooms, bookings, selectedDate, selectedStartHour, selectedDuration]);

  const visibleRooms = useMemo(() => {
    const query = searchValue.trim().toLowerCase();
    const source = rooms.filter((room) => {
      if (bookingSpace === 'stall' && room.type !== 'stall') return false;
      if (bookingSpace === 'corridor' && room.type !== 'corridor') return false;
      if (bookingSpace === 'floor' && (room.type === 'stall' || room.type === 'corridor')) return false;
      if (bookingSpace === 'floor' && discoveryMode === 'floor' && room.floor !== selectedFloor) return false;
      if (selectedWing !== 'all' && room.wing !== selectedWing) return false;
      if (filterType !== 'all' && room.type !== filterType) return false;
      if (
        query &&
        !room.name?.toLowerCase().includes(query) &&
        !room.number.toLowerCase().includes(query)
      ) {
        return false;
      }
      return true;
    });

    return source;
  }, [rooms, discoveryMode, bookingSpace, selectedFloor, selectedWing, filterType, searchValue]);

  const availabilityMap = useMemo(() => {
    const map = new Map<string, RoomAvailability>();
    rooms.forEach((room) => {
      map.set(
        room.id,
        getRoomAvailability(room, bookings, selectedDate, selectedStartHour, selectedDuration),
      );
    });
    return map;
  }, [rooms, bookings, selectedDate, selectedStartHour, selectedDuration]);

  const sortedRooms = useMemo(() => {
    const list = [...visibleRooms];

    if (sortMode === 'name') {
      return list.sort((a, b) => (a.name || a.number).localeCompare(b.name || b.number));
    }

    if (sortMode === 'capacity') {
      return list.sort((a, b) => b.capacity - a.capacity);
    }

    return list.sort((a, b) => {
      const priority = { available: 0, occupied: 1, maintenance: 2 } as const;
      const aState = availabilityMap.get(a.id)?.status ?? 'occupied';
      const bState = availabilityMap.get(b.id)?.status ?? 'occupied';
      return priority[aState] - priority[bState];
    });
  }, [visibleRooms, sortMode, availabilityMap]);

  const recommendedRoomIds = useMemo(() => new Set<string>(), []);

  const isDedicatedStallMode = bookingSpace === 'stall';
  const isDedicatedCorridorMode = bookingSpace === 'corridor';

  const showRegularSections =
    bookingSpace === 'floor' && (filterType === 'all' || filterType === 'lecture' || filterType === 'lab' || filterType === 'seminar');
  const showStallSection = isDedicatedStallMode;
  const showCorridorSection = isDedicatedCorridorMode;

  const standardRooms = sortedRooms.filter((room) => room.type !== 'stall' && room.type !== 'corridor');
  const floorStallRooms = sortedRooms.filter((room) => room.type === 'stall' && !isCanteenStall(room));
  const corridorRooms = sortedRooms.filter((room) => room.type === 'corridor');

  const canteenStalls = useMemo(() => {
    const query = searchValue.trim().toLowerCase();

    const matched = rooms.filter((room) => {
      if (!isCanteenStall(room)) return false;
      if (selectedWing !== 'all' && room.wing !== selectedWing) return false;
      if (query && !room.name?.toLowerCase().includes(query) && !room.number.toLowerCase().includes(query)) {
        return false;
      }
      return true;
    });

    return matched.sort((a, b) => (a.name || a.number).localeCompare(b.name || b.number));
  }, [rooms, selectedWing, searchValue]);

  const roomTypeOptions = useMemo<Array<RoomType | 'all'>>(() => {
    if (bookingSpace === 'floor') {
      return ['all', 'lecture', 'lab', 'seminar'];
    }
    return ['all', 'lecture', 'lab', 'seminar', 'stall', 'corridor'];
  }, [bookingSpace]);

  const wingARooms = standardRooms.filter((room) => room.wing === 'A');
  const wingBRooms = standardRooms.filter((room) => room.wing === 'B');
  const roomsByFloor = FLOOR_ORDER.map((floor) => ({
    floor,
    rooms: sortedRooms.filter((room) => room.floor === floor),
  })).filter((group) => group.rooms.length > 0);

  const recentBookings = useMemo(() => bookings.slice(0, 10), [bookings]);

  const stats = useMemo(() => {
    const total = rooms.length;
    const available = rooms.filter((room) => {
      const availability = getRoomAvailability(
        room,
        bookings,
        selectedDate,
        selectedStartHour,
        selectedDuration,
      );
      return availability.status === 'available';
    }).length;

    const occupied = total - available;
    const labCount = rooms.filter((room) => room.type === 'lab').length;

    return { total, available, occupied, labCount };
  }, [rooms, bookings, selectedDate, selectedStartHour, selectedDuration]);

  const monthGrid = useMemo(() => createMonthGrid(calendarMonth), [calendarMonth]);

  const dailyBookingCount = useMemo(() => {
    const countMap = new Map<string, number>();
    bookings.forEach((booking) => {
      const dateKey = toDateInputValue(new Date(booking.startAt));
      countMap.set(dateKey, (countMap.get(dateKey) ?? 0) + 1);
    });
    return countMap;
  }, [bookings]);

  const openBooking = (room: Room) => {
    const availability = availabilityMap.get(room.id);
    if (!availability || availability.status !== 'available') return;

    setSelectedRoom(room);
    setEventName('');
    setEventNote('');
    setEventError(null);
    setIsBookingOpen(true);
  };

  const closeBooking = () => {
    setIsBookingOpen(false);
    setSelectedRoom(null);
  };

  const confirmBooking = () => {
    if (!selectedRoom) return;

    const normalizedEventName = eventName.trim();
    if (normalizedEventName.length < 3) {
      setEventError('Please enter an event name with at least 3 characters.');
      return;
    }

    const liveAvailability = getRoomAvailability(
      selectedRoom,
      bookings,
      selectedDate,
      selectedStartHour,
      selectedDuration,
    );

    if (liveAvailability.status !== 'available') {
      setEventError(liveAvailability.reason ?? 'This room is not available for this time range.');
      return;
    }

    const startAt = buildDateTime(selectedDate, selectedStartHour);
    const endAt = new Date(startAt);
    endAt.setHours(endAt.getHours() + selectedDuration);

    const newBooking: BookingEntry = {
      id: `${selectedRoom.id}-${Date.now()}`,
      roomId: selectedRoom.id,
      roomName: selectedRoom.name || `Room ${selectedRoom.number}`,
      floor: selectedRoom.floor,
      wing: selectedRoom.wing,
      type: selectedRoom.type,
      startAt: startAt.toISOString(),
      endAt: endAt.toISOString(),
      dateLabel: toDateInputValue(startAt),
      rangeLabel: formatRange(startAt, endAt),
      eventName: normalizedEventName,
      eventNote: eventNote.trim(),
      createdAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    setBookings((prev) => [newBooking, ...prev].slice(0, 42));
    setNotice(`${newBooking.roomName} booked for ${selectedDuration} hour(s).`);

    const toastId = `${Date.now()}-${newBooking.roomId}`;
    setToasts((prev) => [...prev, { id: toastId, message: `${newBooking.roomName} successfully booked` }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((toast) => toast.id !== toastId));
    }, 3000);

    closeBooking();

    window.setTimeout(() => setNotice(null), 3000);
  };

  const beginExperience = () => {
    setIsBooting(true);
    window.setTimeout(() => {
      setShowLanding(false);
    }, 220);
    window.setTimeout(() => {
      setIsBooting(false);
    }, 1400);
  };

  const moveCalendarMonth = (offset: number) => {
    setCalendarMonth((prev) => new Date(prev.getFullYear(), prev.getMonth() + offset, 1));
  };

  if (showLanding) {
    return (
      <div className="serene-app min-h-screen text-slate-900 pb-10">
        <div className="serene-grain" />
        <AnimatePresence>{isBooting && <CenterPulseLoader key="loading-pulse" />}</AnimatePresence>
        <LandingScreen onEnter={beginExperience} />
      </div>
    );
  }

  return (
    <div className="serene-app min-h-screen text-slate-900 pb-10">
      <div className="serene-grain" />

      <AnimatePresence>{isBooting && <CenterPulseLoader key="loading-pulse" />}</AnimatePresence>

      <header className="sticky top-0 z-20 border-b border-sky-100/90 bg-white/82 backdrop-blur-xl">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-[14px] accent-chip flex items-center justify-center">
              <Building2 className="h-5 w-5 text-sky-800" />
            </div>
            <div>
              <p className="eyebrow">Spatial Planner</p>
              <h1 className="text-lg sm:text-[1.55rem] font-black tracking-tight text-slate-900">
                Campus Room Allocation
              </h1>
            </div>
          </div>

          <div className="text-right flex items-center gap-4">
            <button
              onClick={() => setCurrentView(currentView === 'calendar' ? 'floors' : 'calendar')}
              className="ui-pressable bg-sky-50 text-sky-700 hover:bg-sky-100 rounded-lg px-4 py-2 text-sm font-semibold flex items-center gap-2 transition"
            >
              <CalendarDays className="h-4 w-4" />
              {currentView === 'calendar' ? 'Exit Calendar' : 'Event Calendar'}
            </button>
            <div>
              <p className="eyebrow">Current Mode</p>
              <p className="font-semibold text-slate-700">
                {currentView === 'rooms' ? `Floor ${selectedFloor} selected` : currentView === 'calendar' ? 'Calendar View' : 'Floor overview'}
              </p>
            </div>
          </div>
        </div>
      </header>

      <div className="toast-stack" aria-live="polite">
        <AnimatePresence>
          {toasts.map((toast) => (
            <motion.div
              key={toast.id}
              initial={{ opacity: 0, x: 18 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 18 }}
              className="toast-item"
            >
              <CheckCircle2 className="h-4 w-4 status-text-available" />
              <span>{toast.message}</span>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-8 space-y-8 relative z-10">
        {currentView === 'floors' && (
          <section className="grid grid-cols-1 xl:grid-cols-12 gap-5">
            <motion.article
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3 }}
              className="xl:col-span-8 premium-panel rounded-[26px] p-6 sm:p-7 overflow-hidden"
            >
              <div className="hero-wash" />
              <div className="relative">
                <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-sky-200 bg-sky-50/85 text-xs uppercase tracking-[0.18em] text-sky-700">
                  <Sparkles className="h-3.5 w-3.5" />
                  Allocation Overview
                </div>
                <h2 className="mt-4 text-[2.15rem] sm:text-[2.7rem] font-black leading-[1.04] max-w-2xl text-slate-900">
                  Plan rooms by date and duration with a focused, clean interface.
                </h2>
                <p className="mt-3 text-slate-600 max-w-2xl">
                  Choose your date, duration, and filters to find the best rooms instantly.
                </p>

                <div className="mt-6 grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <StatTile icon={<Layers3 className="h-5 w-5" />} label="Total Rooms" value={stats.total.toString()} tone="stone" />
                  <StatTile icon={<CheckCircle2 className="h-5 w-5" />} label="Open" value={stats.available.toString()} tone="available" />
                  <StatTile icon={<Clock3 className="h-5 w-5" />} label="Blocked" value={stats.occupied.toString()} tone="occupied" />
                  <StatTile icon={<FlaskConical className="h-5 w-5" />} label="Labs" value={stats.labCount.toString()} tone="warning" />
                </div>
              </div>
            </motion.article>

            <motion.aside
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, delay: 0.08 }}
              className="xl:col-span-4 premium-panel rounded-[26px] p-4 sm:p-5 h-fit"
            >
              <button
                onClick={() => setTimelineOpen((prev) => !prev)}
                className="w-full flex items-center justify-between text-left"
              >
                <span className="text-sm uppercase tracking-[0.16em] text-slate-600">Recent Bookings</span>
                <ChevronDown
                  className={[
                    'h-4 w-4 text-slate-500 transition-transform',
                    timelineOpen ? 'rotate-180' : 'rotate-0',
                  ].join(' ')}
                />
              </button>

              <AnimatePresence initial={false}>
                {timelineOpen && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    className="overflow-hidden"
                  >
                    <div className="mt-3 space-y-2 max-h-64 overflow-auto pr-1">
                      {recentBookings.length === 0 ? (
                        <p className="text-sm text-slate-500">No recent bookings yet.</p>
                      ) : (
                        recentBookings.map((booking) => (
                          <div key={booking.id} className="rounded-2xl border polished-line bg-white p-3">
                            <p className="font-semibold text-slate-800">{booking.roomName}</p>
                            <p className="text-xs text-slate-600 mt-1">{booking.eventName}</p>
                            <p className="text-[11px] text-slate-500 mt-1">{booking.rangeLabel}</p>
                          </div>
                        ))
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.aside>
          </section>
        )}

        <AnimatePresence mode="wait">
          {notice && (
            <motion.div
              key="notice"
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              className="flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3"
            >
              <CheckCircle2 className="h-5 w-5 text-emerald-700" />
              <p className="font-medium text-emerald-800">{notice}</p>
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence mode="wait">
          {currentView === 'floors' ? (
            <motion.section
              key="floors-view"
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 20 }}
              transition={{ duration: 0.22 }}
            >
              <div className="flex items-end justify-between gap-3 mb-5">
                <div>
                  <h3 className="text-[1.95rem] sm:text-[2.3rem] font-black text-slate-900">Choose Your Floor</h3>
                  <p className="text-slate-600 mt-1">Floors that meet your intake targets are highlighted.</p>
                </div>
                <motion.button
                  whileHover={{ y: -1, scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={() => {
                    setBookingSpace('floor');
                    setFilterType('all');
                    setDiscoveryMode('timeslot');
                    setCurrentView('rooms');
                  }}
                  className="timeslot-cta px-4 py-2 rounded-xl border text-sm font-semibold"
                >
                  Find by Time Slot
                </motion.button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                {floorsSummary.map((item, index) => (
                  <motion.button
                    key={item.floor}
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.25, delay: index * 0.04 }}
                    whileHover={{ y: -3 }}
                    whileTap={{ scale: 0.986 }}
                    onClick={() => {
                      setSelectedFloor(item.floor);
                      setBookingSpace('floor');
                      setFilterType('all');
                      setDiscoveryMode('floor');
                      setCurrentView('rooms');
                      setSearchValue('');
                    }}
                    className={[
                      'floor-tile ui-pressable text-left rounded-[22px] p-5 sm:p-6',
                      item.requirementMet ? 'floor-match' : '',
                    ].join(' ')}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs uppercase tracking-[0.17em] text-slate-500">Floor {item.floor}</span>
                      <span className="status-number status-number-available">{item.available} open</span>
                    </div>

                    <p className="mt-4 text-4xl font-black text-slate-900">{item.total}</p>
                    <p className="text-sm text-slate-600">rooms in this level</p>

                    <div className="mt-4 flex items-center gap-3 text-xs">
                      <span className="status-number status-number-available">Labs {item.availableLabs}</span>
                      <span className="status-number status-number-warning">Classrooms {item.availableClassrooms}</span>
                      <span className="status-number status-number-occupied">Blocked {item.occupied}</span>
                    </div>

                    <p className="mt-3 text-xs text-slate-500">
                      {item.requirementMet ? 'Meets current intake target' : 'Below current target'}
                    </p>
                  </motion.button>
                ))}
              </div>

              <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-5">
                <motion.button
                  whileHover={{ y: -3 }}
                  whileTap={{ scale: 0.986 }}
                  onClick={() => {
                    setBookingSpace('stall');
                    setFilterType('stall');
                    setDiscoveryMode('floor');
                    setSelectedWing('all');
                    setCurrentView('rooms');
                    setSearchValue('');
                  }}
                  className="floor-tile ui-pressable text-left rounded-[22px] p-5 sm:p-6 border border-emerald-200 bg-emerald-50/70"
                >
                  <span className="text-xs uppercase tracking-[0.17em] text-emerald-700"></span>
                  <p className="mt-3 text-2xl font-black text-emerald-900">Stall Booking</p>
                  <p className="mt-2 text-sm text-emerald-800">Includes all floor stalls and both canteen stalls.</p>
                </motion.button>

                <motion.button
                  whileHover={{ y: -3 }}
                  whileTap={{ scale: 0.986 }}
                  onClick={() => {
                    setBookingSpace('corridor');
                    setFilterType('corridor');
                    setDiscoveryMode('floor');
                    setSelectedWing('all');
                    setCurrentView('rooms');
                    setSearchValue('');
                  }}
                  className="floor-tile ui-pressable text-left rounded-[22px] p-5 sm:p-6 border border-cyan-200 bg-cyan-50/70"
                >
                  <span className="text-xs uppercase tracking-[0.17em] text-cyan-700"></span>
                  <p className="mt-3 text-2xl font-black text-cyan-900">Corridor Booking</p>
                  <p className="mt-2 text-sm text-cyan-800">Book corridor spaces across both wings on every floor.</p>
                </motion.button>
              </div>
            </motion.section>
          ) : currentView === 'rooms' ? (
            <motion.section
              key="rooms-view"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              transition={{ duration: 0.22 }}
              className="space-y-6"
            >
              <motion.button
                whileHover={{ x: -2 }}
                whileTap={{ scale: 0.98 }}
                onClick={() => {
                  setBookingSpace('floor');
                  setFilterType('all');
                  setCurrentView('floors');
                }}
                className="ui-link-btn inline-flex items-center gap-1.5 text-sky-700 hover:text-sky-900 transition-colors"
              >
                <ChevronLeft className="h-5 w-5" />
                Back to floors
              </motion.button>

              {(isDedicatedStallMode || isDedicatedCorridorMode) && (
                <div className="rounded-2xl border polished-line bg-white px-4 py-3">
                  <p className="text-xs uppercase tracking-[0.14em] text-slate-500">Dedicated Booking Space</p>
                  <p className="mt-1 text-lg font-black text-slate-900">
                    {isDedicatedStallMode ? 'Stall Booking Space' : 'Corridor Booking Space'}
                  </p>
                </div>
              )}

              <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
                <aside className="xl:col-span-4 premium-panel rounded-[22px] p-5 sm:p-6 space-y-5 h-fit">
                  <h4 className="text-lg font-bold text-slate-900">Schedule & Filters</h4>

                  <div>
                    <p className="text-xs uppercase tracking-[0.16em] text-slate-500 mb-2">Find Rooms By</p>
                    <div className="grid grid-cols-2 gap-2">
                      <ToggleButton
                        active={discoveryMode === 'floor'}
                        onClick={() => setDiscoveryMode('floor')}
                        label="Floor"
                      />
                      <ToggleButton
                        active={discoveryMode === 'timeslot'}
                        disabled={isDedicatedStallMode || isDedicatedCorridorMode}
                        onClick={() => setDiscoveryMode('timeslot')}
                        label="Time Slot"
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <p className="text-xs uppercase tracking-[0.16em] text-slate-500">Date</p>
                    <label className="field-shell">
                      <CalendarDays className="h-4 w-4 text-sky-700" />
                      <input
                        type="date"
                        value={selectedDate}
                        onChange={(event) => setSelectedDate(event.target.value)}
                        className="field-input"
                      />
                    </label>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-2">
                      <p className="text-xs uppercase tracking-[0.16em] text-slate-500">Start Time</p>
                      <label className="field-shell">
                        <Clock3 className="h-4 w-4 text-sky-700" />
                        <select
                          value={selectedStartHour}
                          onChange={(event) => setSelectedStartHour(Number(event.target.value))}
                          className="field-input"
                        >
                          {START_HOURS.map((hour) => (
                            <option key={hour} value={hour}>
                              {formatHour(hour)}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>

                    <div className="space-y-2">
                      <p className="text-xs uppercase tracking-[0.16em] text-slate-500">Duration</p>
                      <label className="field-shell">
                        <Clock3 className="h-4 w-4 text-sky-700" />
                        <select
                          value={selectedDuration}
                          onChange={(event) => setSelectedDuration(Number(event.target.value))}
                          className="field-input"
                        >
                          {DURATION_OPTIONS.map((duration) => (
                            <option key={duration} value={duration}>
                              {duration} hours
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                  </div>

                  <div>
                    <p className="text-xs uppercase tracking-[0.16em] text-slate-500 mb-2">Wing</p>
                    <div className="grid grid-cols-3 gap-2">
                      {(['all', 'A', 'B'] as const).map((wing) => (
                        <ToggleButton
                          key={wing}
                          active={selectedWing === wing}
                          onClick={() => setSelectedWing(wing)}
                          label={wing === 'all' ? 'All' : `Wing ${wing}`}
                        />
                      ))}
                    </div>
                  </div>

                  <div>
                    <p className="text-xs uppercase tracking-[0.16em] text-slate-500 mb-2">Room Type</p>
                    <div className="flex flex-wrap gap-2">
                      {roomTypeOptions.map((type) => (
                        <ToggleButton
                          key={type}
                          active={filterType === type}
                          onClick={() => setFilterType(type)}
                          label={type}
                          className="flex-1 min-w-[30%] capitalize"
                        />
                      ))}
                    </div>
                  </div>

                  <div>
                    <p className="text-xs uppercase tracking-[0.16em] text-slate-500 mb-2">Sort Rooms</p>
                    <label className="field-shell">
                      <Layers3 className="h-4 w-4 text-sky-700" />
                      <select
                        value={sortMode}
                        onChange={(event) => setSortMode(event.target.value as SortMode)}
                        className="field-input"
                      >
                        <option value="availability">By availability</option>
                        <option value="name">By name</option>
                        <option value="capacity">By capacity</option>
                      </select>
                    </label>
                  </div>

                  <div>
                    <p className="text-xs uppercase tracking-[0.16em] text-slate-500 mb-2">Search</p>
                    <label className="field-shell">
                      <Search className="h-4 w-4 text-slate-400" />
                      <input
                        value={searchValue}
                        onChange={(event) => setSearchValue(event.target.value)}
                        placeholder="Name or room number"
                        className="field-input"
                      />
                    </label>
                  </div>

                  <div className="bg-[#cae2d6] rounded-[24px] p-5 shadow-sm">
                    <div className="flex items-center justify-between mb-6">
                      <div className="flex items-center gap-3">
                        <div className="bg-white rounded-full h-12 w-12 flex items-center justify-center shadow-sm">
                          <CalendarDays className="h-5 w-5 text-slate-800" />
                        </div>
                        <p className="text-base font-semibold text-slate-800">
                          {MONTHS[calendarMonth.getMonth()]} {calendarMonth.getFullYear()}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button className="h-9 w-9 rounded-full flex items-center justify-center border border-white/60 text-slate-700 hover:bg-white/20 transition-colors" onClick={() => moveCalendarMonth(-1)}>
                          <ChevronLeft className="h-4 w-4" />
                        </button>
                        <button className="h-9 w-9 rounded-full flex items-center justify-center border border-white/60 text-slate-700 hover:bg-white/20 transition-colors" onClick={() => moveCalendarMonth(1)}>
                          <ChevronRight className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-7 gap-y-2 gap-x-1">
                      {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((day, i) => (
                        <div key={`header-${i}`} className="text-center text-[13px] font-medium text-slate-700 mb-1">
                          {day}
                        </div>
                      ))}
                      {monthGrid.map((cell) => {
                        if (!cell.inCurrentMonth) {
                          return (
                            <div key={cell.key} className="h-9 w-9 mx-auto rounded-full border border-dashed border-slate-400/40 text-slate-500/80 flex items-center justify-center text-[13px]">
                              {cell.day}
                            </div>
                          );
                        }

                        const count = dailyBookingCount.get(cell.date) ?? 0;
                        const isSelected = cell.date === selectedDate;

                        return (
                          <button
                            key={cell.key}
                            onClick={() => setSelectedDate(cell.date)}
                            className={[
                              'h-9 w-9 mx-auto rounded-full flex items-center justify-center text-[13px] font-medium transition-colors',
                              isSelected
                                ? 'bg-[#1b252a] text-white shadow-sm'
                                : count > 0 // occupied day
                                ? 'bg-[#d8c8ea] text-slate-900'
                                : 'bg-white text-slate-800 hover:bg-white/70',
                            ].join(' ')}
                          >
                            <span>{cell.day}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </aside>

                <div className="xl:col-span-8 space-y-5">
                  {isDedicatedStallMode || isDedicatedCorridorMode || discoveryMode === 'floor' ? (
                    <>
                      {showRegularSections && selectedWing !== 'B' && (
                        <WingSection
                          title="Wing A"
                          rooms={wingARooms}
                          onBook={openBooking}
                          availabilityMap={availabilityMap}
                          recommendedRoomIds={recommendedRoomIds}
                        />
                      )}
                      {showRegularSections && selectedWing !== 'A' && (
                        <WingSection
                          title="Wing B"
                          rooms={wingBRooms}
                          onBook={openBooking}
                          availabilityMap={availabilityMap}
                          recommendedRoomIds={recommendedRoomIds}
                        />
                      )}
                      {showStallSection && (
                        <WingSection
                          title="Stall Booking"
                          rooms={[...floorStallRooms, ...canteenStalls]}
                          onBook={openBooking}
                          availabilityMap={availabilityMap}
                          recommendedRoomIds={recommendedRoomIds}
                          countLabel="Stalls"
                        />
                      )}
                      {showCorridorSection && (
                        <WingSection
                          title="Corridor Booking"
                          rooms={corridorRooms}
                          onBook={openBooking}
                          availabilityMap={availabilityMap}
                          recommendedRoomIds={recommendedRoomIds}
                          countLabel="Corridors"
                        />
                      )}
                    </>
                  ) : (
                    roomsByFloor.map((group) => (
                      <FloorSection
                        key={`floor-group-${group.floor}`}
                        floor={group.floor}
                        rooms={group.rooms}
                        onBook={openBooking}
                        availabilityMap={availabilityMap}
                      />
                    ))
                  )}

                  {visibleRooms.length === 0 && (
                    <div className="rounded-3xl border border-slate-200 bg-white/80 p-8 text-center text-slate-600">
                      No rooms match your filters for this floor.
                    </div>
                  )}
                </div>
              </div>
            </motion.section>
          ) : currentView === 'calendar' ? (
            <CalendarView key="calendar-view" bookings={bookings} onExit={() => setCurrentView('floors')} />
          ) : null}
        </AnimatePresence>
      </main>

      <AnimatePresence>
        {isBookingOpen && selectedRoom && (
          <motion.div
            key="booking-modal"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-sky-950/30 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ opacity: 0, y: 16, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 16, scale: 0.98 }}
              className="w-full max-w-xl rounded-[24px] overflow-hidden border polished-line bg-white shadow-[0_24px_60px_rgba(15,23,42,0.18)]"
            >
              <div className="px-6 py-5 border-b border-slate-200">
                <p className="text-xs uppercase tracking-[0.16em] text-slate-500">Confirm Reservation</p>
                <h3 className="text-2xl font-black mt-1 text-slate-900">
                  {selectedRoom.name || `Room ${selectedRoom.number}`}
                </h3>
                <p className="text-sm text-slate-600 mt-1">
                  {selectedDate} · {formatHour(selectedStartHour)} · {selectedDuration} hours · Wing {selectedRoom.wing}
                </p>
              </div>

              <div className="px-6 py-5 space-y-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Event Name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    autoFocus
                    value={eventName}
                    onChange={(event) => {
                      setEventName(event.target.value);
                      setEventError(null);
                    }}
                    placeholder="For example: Embedded Systems Workshop"
                    className="w-full rounded-xl bg-white border border-sky-100 px-4 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-200"
                  />
                  {eventError && <p className="mt-1 text-sm text-rose-600">{eventError}</p>}
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Note / Purpose</label>
                  <textarea
                    value={eventNote}
                    onChange={(event) => setEventNote(event.target.value)}
                    rows={3}
                    placeholder="Optional context for faculty or operations"
                    className="w-full rounded-xl bg-white border border-sky-100 px-4 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-200 resize-none"
                  />
                </div>
              </div>

              <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
                <motion.button
                  whileTap={{ scale: 0.98 }}
                  onClick={closeBooking}
                  className="ui-pressable px-4 py-2 rounded-xl border border-sky-200 text-sm font-semibold text-slate-600 hover:bg-sky-50 transition-colors"
                >
                  Cancel
                </motion.button>
                <motion.button
                  whileTap={{ scale: 0.98 }}
                  onClick={confirmBooking}
                  className="ui-pressable px-4 py-2 rounded-xl text-sm font-semibold bg-sky-900 text-white hover:bg-sky-700 transition-colors"
                >
                  Confirm Booking
                </motion.button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function WingSection({
  title,
  rooms,
  onBook,
  availabilityMap,
  recommendedRoomIds,
  countLabel = 'Rooms',
}: {
  title: string;
  rooms: Room[];
  onBook: (room: Room) => void;
  availabilityMap: Map<string, RoomAvailability>;
  recommendedRoomIds: Set<string>;
  countLabel?: string;
}) {
  if (rooms.length === 0) return null;

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h4 className="text-xl font-black tracking-tight text-slate-900">{title}</h4>
        <span className="text-xs uppercase tracking-[0.14em] rounded-full px-3 py-1 border polished-line text-slate-600 bg-white/75">
          {rooms.length} {countLabel}
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {rooms.map((room) => (
          <RoomCard
            key={room.id}
            room={room}
            onBook={onBook}
            availability={availabilityMap.get(room.id)}
            isRecommended={recommendedRoomIds.has(room.id)}
          />
        ))}
      </div>
    </section>
  );
}

function FloorSection({
  floor,
  rooms,
  onBook,
  availabilityMap,
}: {
  floor: number;
  rooms: Room[];
  onBook: (room: Room) => void;
  availabilityMap: Map<string, RoomAvailability>;
}) {
  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h4 className="text-xl font-black tracking-tight text-slate-900">Floor {floor}</h4>
        <span className="text-xs uppercase tracking-[0.14em] rounded-full px-3 py-1 border polished-line text-slate-600 bg-white/75">
          {rooms.length} Rooms
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {rooms.map((room) => (
          <RoomCard
            key={`timeslot-${room.id}`}
            room={room}
            onBook={onBook}
            availability={availabilityMap.get(room.id)}
            isRecommended={false}
          />
        ))}
      </div>
    </section>
  );
}

function RoomCard({
  room,
  onBook,
  availability,
  isRecommended,
}: {
  room: Room;
  onBook: (room: Room) => void;
  availability?: RoomAvailability;
  isRecommended: boolean;
}) {
  const state = availability?.status ?? room.status;
  const isAvailable = state === 'available';

  return (
    <motion.article
      whileHover={{ y: -3, scale: 1.006 }}
      transition={{ type: 'spring', stiffness: 220, damping: 18 }}
      className={[
        `room-shell room-shell-${state} rounded-[18px] p-4 border room-interact-${state}`,
        isRecommended ? 'room-recommended' : '',
      ].join(' ')}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h5 className="font-bold text-lg leading-tight text-slate-900">{room.name || `Room ${room.number}`}</h5>
          <p className="text-xs uppercase tracking-[0.16em] text-slate-500 mt-1">{room.number}</p>
          <p className="text-xs text-slate-500 mt-1">Floor {room.floor} · Wing {room.wing}</p>
        </div>
        <span className={`status-chip status-chip-${state}`}>{STATUS_LABEL[state]}</span>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2 text-sm text-slate-700">
        <div className="rounded-xl bg-sky-50 border border-sky-100 px-3 py-2 flex items-center gap-2">
          <Users className="h-4 w-4 text-sky-700" />
          {room.capacity} seats
        </div>
        <div className="rounded-xl bg-sky-50 border border-sky-100 px-3 py-2 flex items-center gap-2">
          <FlaskConical className="h-4 w-4 text-sky-700" />
          {room.type === 'lab'
            ? 'Lab'
            : room.type === 'seminar'
              ? 'Seminar'
              : room.type === 'stall'
                ? 'Stall'
                : room.type === 'corridor'
                  ? 'Corridor'
                  : 'Lecture'}
        </div>
      </div>

      {availability?.reason && !isAvailable && <p className="text-xs text-slate-500 mt-3">{availability.reason}</p>}
      {isRecommended && <p className="text-xs status-text-available mt-2">Matches intake target</p>}

      <motion.button
        whileTap={{ scale: 0.98 }}
        disabled={!isAvailable}
        onClick={() => onBook(room)}
        className="ui-pressable reserve-action-btn mt-4 w-full rounded-xl py-2.5 font-semibold text-sm transition-all disabled:cursor-not-allowed disabled:opacity-55 bg-sky-900 text-white hover:bg-sky-700"
      >
        {isAvailable
          ? room.type === 'stall'
            ? 'Reserve Stall'
            : room.type === 'corridor'
              ? 'Reserve Corridor'
              : 'Reserve Room'
          : state === 'occupied'
            ? 'Unavailable'
            : 'Under Maintenance'}
      </motion.button>
    </motion.article>
  );
}

function ToggleButton({
  active,
  disabled = false,
  onClick,
  label,
  className = '',
}: {
  active: boolean;
  disabled?: boolean;
  onClick: () => void;
  label: string;
  className?: string;
}) {
  return (
    <motion.button
      whileHover={{ y: -1 }}
      whileTap={{ scale: 0.97 }}
      disabled={disabled}
      onClick={onClick}
      className={[
        'ui-pressable rounded-xl px-3 py-2 text-xs font-semibold uppercase tracking-[0.06em] transition-colors disabled:cursor-not-allowed disabled:opacity-55',
        className,
        active
          ? 'bg-sky-900 text-white'
          : 'bg-white border border-sky-100 text-slate-600 hover:bg-sky-50',
      ].join(' ')}
    >
      {label}
    </motion.button>
  );
}

function StatTile({
  icon,
  label,
  value,
  tone,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  tone: 'stone' | 'available' | 'occupied' | 'warning';
}) {
  return (
    <div className={`stat-tile stat-tile-${tone} rounded-2xl px-4 py-3`}>
      <div className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-white border border-slate-200 text-slate-700">{icon}</div>
      <p className="mt-2 text-xs uppercase tracking-[0.14em] text-slate-500">{label}</p>
      <p className={[
        'text-2xl font-black mt-1',
        tone === 'available'
          ? 'status-text-available'
          : tone === 'occupied'
            ? 'status-text-occupied'
            : tone === 'warning'
              ? 'status-text-warning'
              : 'text-slate-900',
      ].join(' ')}>{value}</p>
    </div>
  );
}

function CenterPulseLoader() {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[100] pulse-loader-wrap"
    >
      <div className="pulse-loader-center">
        <div className="pulse-rings" />
        <div className="pulse-lines" />
        <div className="pulse-icon-shell">
          <MapPin className="h-8 w-8 text-sky-100" />
        </div>
        <p className="pulse-title">Syncing Spaces</p>
      </div>
    </motion.div>
  );
}

function LandingScreen({ onEnter }: { onEnter: () => void }) {
  const letters = 'SpaceSync'.split('');

  return (
    <motion.section
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.65 }}
      className="landing-stage"
    >
      <div
        className="landing-image"
        style={{
          backgroundImage: `linear-gradient(115deg, rgba(6, 12, 22, 0.8), rgba(8, 19, 34, 0.75), rgba(11, 28, 48, 0.7)), url(${landingImage})`,
        }}
      />

      <div className="landing-chrome">
        <span>Journal</span>
        <span>Contact &amp; Devs</span>
      </div>

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.72, delay: 0.2 }}
        className="landing-center"
      >
        <p className="landing-eyebrow">Campus Room Intelligence</p>
        <div className="ink-stage">
          <h1 className="landing-title">
            {letters.map((letter, index) => (
              <span
                key={`${letter}-${index}`}
                className="ink-letter"
                style={{ animationDelay: `${0.1 + index * 0.08}s` }}
              >
                {letter}
              </span>
            ))}
          </h1>
        </div>
        <p className="landing-subtitle">
          Unified control for room allocation, booking flow, and schedule harmony.
        </p>
        <motion.button
          whileHover={{ y: -2, scale: 1.01 }}
          whileTap={{ scale: 0.985 }}
          onClick={onEnter}
          className="landing-enter"
        >
          Enter Platform
          <MoveRight className="h-4 w-4" />
        </motion.button>
      </motion.div>
    </motion.section>
  );
}

export default App;
