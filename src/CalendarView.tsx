import { useMemo } from 'react';
import { motion } from 'framer-motion';
import { Calendar as CalendarIcon, Clock, MapPin, Users } from 'lucide-react';
import type { BookingEntry } from './App';

export function CalendarView({
  bookings,
}: {
  bookings: BookingEntry[];
  onExit: () => void;
}) {
  const sortedBookings = useMemo(() => {
    return [...bookings].sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime());
  }, [bookings]);

  const stats = {
    total: bookings.length,
    upcoming: bookings.filter(b => new Date(b.endAt).getTime() > Date.now()).length,
  };

  return (
    <motion.section
      key="calendar-view"
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -15 }}
      transition={{ duration: 0.3 }}
      className="space-y-6"
    >
      <div className="flex items-end justify-between gap-3 mb-5">
        <div>
          <h3 className="text-[1.95rem] sm:text-[2.3rem] font-black text-slate-900">Event Agendas</h3>
          <p className="text-slate-600 mt-1">A better view of your upcoming and past events.</p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="col-span-1 border border-slate-200 bg-white rounded-[26px] p-6 shadow-sm">
          <div className="flex flex-col gap-4">
            <h4 className="font-bold text-lg text-slate-800">Stats</h4>
            <div className="flex justify-between bg-sky-50 rounded-xl p-4">
              <span className="text-sky-800 font-medium">Total Bookings</span>
              <span className="font-bold text-sky-900">{stats.total}</span>
            </div>
            <div className="flex justify-between bg-emerald-50 rounded-xl p-4">
              <span className="text-emerald-800 font-medium">Upcoming Events</span>
              <span className="font-bold text-emerald-900">{stats.upcoming}</span>
            </div>
          </div>
        </div>

        <div className="col-span-2 border border-slate-200 bg-white rounded-[26px] p-6 shadow-sm min-h-[500px]">
          <h4 className="font-bold text-lg text-slate-800 mb-6 flex gap-2 items-center">
            <CalendarIcon className="h-5 w-5 text-indigo-500" /> All Events Agenda
          </h4>
          
          <div className="space-y-4">
            {sortedBookings.length === 0 ? (
              <div className="text-center py-12 text-slate-500 bg-slate-50 rounded-2xl border border-dashed border-slate-200">
                <CalendarIcon className="h-10 w-10 mx-auto text-slate-300 mb-3" />
                <p>No bookings have been made yet.</p>
              </div>
            ) : (
              sortedBookings.map((b) => (
                <div key={b.id} className="relative z-10">
                  <div className="absolute -left-[9px] top-[26px] h-4 w-4 rounded-full bg-white border-[3px] border-indigo-400" />
                  <div className="pl-6 pb-6 border-l-2 border-slate-100 last:border-transparent last:pb-0">
                    <div className="bg-slate-50 rounded-2xl p-4 border border-slate-100/60 hover:bg-slate-100/80 transition shadow-sm">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-2">
                        <h5 className="font-bold text-slate-800 text-lg">{b.eventName}</h5>
                        <span className="px-3 py-1 bg-indigo-100 text-indigo-800 rounded-full text-xs font-bold tracking-wide">
                          {b.dateLabel}
                        </span>
                      </div>
                      {b.eventNote && <p className="text-slate-600 text-sm mb-4">{b.eventNote}</p>}
                      
                      <div className="flex flex-wrap gap-4 text-sm text-slate-500 font-medium">
                        <div className="flex items-center gap-1.5 bg-white px-2 py-1 rounded border border-slate-200/60 shadow-sm">
                          <Clock className="w-4 h-4 text-slate-400" /> {b.rangeLabel}
                        </div>
                        <div className="flex items-center gap-1.5 bg-white px-2 py-1 rounded border border-slate-200/60 shadow-sm">
                          <MapPin className="w-4 h-4 text-slate-400" /> Floor {b.floor} &bull; {b.roomName}
                        </div>
                        <div className="flex items-center gap-1.5 bg-white px-2 py-1 rounded border border-slate-200/60 shadow-sm">
                          <Users className="w-4 h-4 text-slate-400" /> {b.type.charAt(0).toUpperCase() + b.type.slice(1)}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </motion.section>
  );
}