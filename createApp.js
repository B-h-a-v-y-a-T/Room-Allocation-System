import fs from 'fs';

const appCode = `import React, { useState } from 'react';
import { MOCK_ROOMS, Room, RoomType } from './mockData';
import { Building, MapPin, Search, CalendarCheck, CheckCircle, Info } from 'lucide-react';

function App() {
  const [selectedFloor, setSelectedFloor] = useState<number>(1);
  const [filterType, setFilterType] = useState<RoomType | 'all'>('all');
  const [rooms, setRooms] = useState<Room[]>(MOCK_ROOMS);
  
  // Booking State
  const [selectedRoom, setSelectedRoom] = useState<Room | null>(null);
  const [bookingModalOpen, setBookingModalOpen] = useState(false);

  const handleBookRoom = (room: Room) => {
    setSelectedRoom(room);
    setBookingModalOpen(true);
  };

  const confirmBooking = () => {
    if (selectedRoom) {
      setRooms(rooms.map(r => r.id === selectedRoom.id ? { ...r, status: 'occupied' } : r));
      setBookingModalOpen(false);
      setSelectedRoom(null);
      alert('Room booked successfully!');
    }
  };

  const filteredRooms = rooms.filter(room => {
    const floorMatch = room.floor === selectedFloor;
    const typeMatch = filterType === 'all' || room.type === filterType;
    return floorMatch && typeMatch;
  });

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'available': return 'bg-green-100 text-green-800 border-green-200';
      case 'occupied': return 'bg-red-100 text-red-800 border-red-200';
      case 'maintenance': return 'bg-yellow-100 text-yellow-800 border-yellow-200';
      default: return 'bg-gray-100 text-gray-800 border-gray-200';
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      <header className="bg-white shadow">
        <div className="max-w-7xl mx-auto py-6 px-4 sm:px-6 lg:px-8 flex items-center">
          <Building className="h-8 w-8 text-indigo-600 mr-3" />
          <h1 className="text-3xl font-bold text-gray-900">Room Allocation System</h1>
        </div>
      </header>

      <main className="flex-1 w-full max-w-7xl mx-auto py-8 px-4 sm:px-6 lg:px-8 grid grid-cols-1 md:grid-cols-4 gap-6">
        
        {/* Left Sidebar - Navigation & Filters */}
        <aside className="md:col-span-1 flex flex-col gap-6">
          <div className="bg-white p-4 rounded-xl shadow-sm border border-gray-100">
            <h2 className="text-lg font-semibold mb-4 flex items-center"><MapPin className="h-5 w-5 mr-2" /> Select Floor</h2>
            <div className="flex flex-col gap-2">
              {[1, 2, 3, 4, 5, 6].map(floor => (
                <button
                  key={floor}
                  onClick={() => setSelectedFloor(floor)}
                  className={\`px-4 py-2 rounded-lg text-left transition-colors \${selectedFloor === floor ? 'bg-indigo-600 text-white font-medium' : 'bg-gray-50 text-gray-700 hover:bg-gray-100'}\`}
                >
                  Floor {floor}
                </button>
              ))}
            </div>
          </div>

          <div className="bg-white p-4 rounded-xl shadow-sm border border-gray-100">
            <h2 className="text-lg font-semibold mb-4 flex items-center"><Search className="h-5 w-5 mr-2" /> Filter by Type</h2>
            <div className="flex flex-col gap-2">
              {(['all', 'lecture', 'lab'] as const).map(type => (
                <label key={type} className="flex items-center space-x-3 cursor-pointer">
                  <input
                    type="radio"
                    name="roomType"
                    checked={filterType === type}
                    onChange={() => setFilterType(type as any)}
                    className="h-4 w-4 text-indigo-600 focus:ring-indigo-500 border-gray-300"
                  />
                  <span className="text-gray-700 capitalize">{type}</span>
                </label>
              ))}
            </div>
          </div>
        </aside>

        {/* Main Content - Room Grid */}
        <section className="md:col-span-3 flex flex-col gap-6">
          <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
            <div className="flex justify-between items-center mb-6">
              <h2 className="text-2xl font-bold flex items-center">
                Floor {selectedFloor} Overview
              </h2>
              <div className="flex space-x-4 text-sm">
                <span className="flex items-center"><span className="w-3 h-3 rounded-full bg-green-400 mr-2"></span> Available</span>
                <span className="flex items-center"><span className="w-3 h-3 rounded-full bg-red-400 mr-2"></span> Occupied</span>
                <span className="flex items-center"><span className="w-3 h-3 rounded-full bg-yellow-400 mr-2"></span> Maintenance</span>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
              {/* Wing A */}
              <div>
                <h3 className="text-lg font-medium text-gray-500 border-b pb-2 mb-4">Wing A (Dept 1)</h3>
                <div className="grid grid-cols-2 gap-4">
                  {filteredRooms.filter(r => r.wing === 'A').map(room => (
                    <RoomCard key={room.id} room={room} onBook={handleBookRoom} getStatusColor={getStatusColor} />
                  ))}
                  {filteredRooms.filter(r => r.wing === 'A').length === 0 && (
                    <p className="text-gray-400 italic">No rooms match criteria</p>
                  )}
                </div>
              </div>

              {/* Wing B */}
              <div>
                <h3 className="text-lg font-medium text-gray-500 border-b pb-2 mb-4">Wing B (Dept 2)</h3>
                <div className="grid grid-cols-2 gap-4">
                  {filteredRooms.filter(r => r.wing === 'B').map(room => (
                    <RoomCard key={room.id} room={room} onBook={handleBookRoom} getStatusColor={getStatusColor} />
                  ))}
                  {filteredRooms.filter(r => r.wing === 'B').length === 0 && (
                    <p className="text-gray-400 italic">No rooms match criteria</p>
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      {bookingModalOpen && selectedRoom && (
        <div className="fixed inset-0 z-50 flex flex-col justify-center items-center bg-black bg-opacity-50 px-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md p-6">
            <h3 className="text-2xl font-bold mb-2">Confirm Booking</h3>
            <p className="text-gray-600 mb-6">Are you sure you want to book this room?</p>
            
            <div className="bg-gray-50 p-4 rounded-lg mb-6 border border-gray-200">
              <p className="flex items-center text-lg font-medium"><CalendarCheck className="mr-2 h-5 w-5 text-indigo-600" /> Room {selectedRoom.number}</p>
              <p className="text-gray-500 mt-1 capitalize">{selectedRoom.type} • Capacity: {selectedRoom.capacity}</p>
            </div>

            <div className="flex justify-end space-x-3">
              <button 
                onClick={() => setBookingModalOpen(false)}
                className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50"
              >
                Cancel
              </button>
              <button 
                onClick={confirmBooking}
                className="px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 flex items-center"
              >
                <CheckCircle className="mr-2 h-4 w-4" /> Book Room
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function RoomCard({ room, onBook, getStatusColor }: { room: Room, onBook: (r: Room) => void, getStatusColor: (s: string) => string }) {
  return (
    <div className={\`p-4 rounded-xl border \${getStatusColor(room.status)} flex flex-col justify-between transition-transform hover:scale-105 shadow-sm\`}>
      <div className="flex justify-between items-start mb-2">
        <span className="font-bold text-lg">{room.number}</span>
        <span className="text-xs uppercase font-bold tracking-wider opacity-70 flex items-center">
          {room.type === 'lecture' ? 'Lec' : 'Lab'}
        </span>
      </div>
      <div className="text-sm opacity-80 mb-4 flex items-center">
        <Info className="h-4 w-4 mr-1" />
        Capacity: {room.capacity}
      </div>
      <button 
        disabled={room.status !== 'available'}
        onClick={() => onBook(room)}
        className={\`w-full py-2 rounded-lg font-medium text-sm transition-colors \${room.status === 'available' ? 'bg-white text-indigo-600 shadow-sm hover:bg-indigo-50 border border-indigo-100' : 'bg-gray-200 opacity-50 cursor-not-allowed text-gray-600'}\`}
      >
        {room.status === 'available' ? 'Book Room' : room.status === 'occupied' ? 'Occupied' : 'Maintenance'}
      </button>
    </div>
  );
}

export default App;
`;

fs.writeFileSync('src/App.tsx', appCode);

console.log('App.tsx generated successfully!');
