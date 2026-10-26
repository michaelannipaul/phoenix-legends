import { useState, useEffect } from 'react';
import Link from 'next/link';
import { deletePlatformUser, getAllPlatformUsers } from '../lib/apiClient';

export default function SuperAdminPanel({ currentUser }: { currentUser: any }) {
  const [users, setUsers] = useState<any[]>([]);

  useEffect(() => {
    if (currentUser?.email === 'aniruddhap626@gmail.com') {
      loadUsers();
    }
  }, [currentUser]);

  const loadUsers = async () => {
    try {
      const data = await getAllPlatformUsers();
      setUsers(data);
    } catch (err) {
      console.error("Failed to load users", err);
    }
  };

  if (currentUser?.email !== 'aniruddhap626@gmail.com') return null;

  const handleDelete = async (targetEmail: string) => {
    if (!confirm(`WIPE ALL DATA FOR ${targetEmail}? This is permanent.`)) return;
    try {
      await deletePlatformUser(targetEmail);
      alert(`${targetEmail} wiped successfully.`);
      loadUsers(); // Refresh the list
    } catch (err) {
      alert("Error deleting user.");
    }
  };

  return (
    <div className="mt-8 p-4 border border-red-900 bg-black rounded-lg">
      <div className="flex justify-between items-center mb-6 border-b border-red-900 pb-2">
        <h3 className="text-red-500 font-bold text-xl">RESTRICTED: Boss Override</h3>
        <span className="bg-red-900 text-white px-3 py-1 rounded font-bold">
          Total Strength: {users.length}
        </span>
      </div>
      
      <div className="flex flex-col gap-4">
        {users.map((u, i) => (
          <div key={i} className="flex justify-between items-center bg-gray-900 p-4 rounded border border-gray-700">
            <div>
              <Link
                href={`/boss-admin/player/${u.email}`}
                className="text-blue-500 hover:text-blue-400 underline cursor-pointer font-bold block"
              >
                {u.name}
              </Link>
              <p className="text-gray-400 text-sm">{u.email}</p>
              <p className="text-gray-400 text-sm">{u.phone}</p>
            </div>
            <button onClick={() => handleDelete(u.email)} className="bg-red-600 text-white px-4 py-2 rounded font-bold hover:bg-red-700">
              Erase
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}