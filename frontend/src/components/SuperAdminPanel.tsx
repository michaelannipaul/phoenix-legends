import { useState } from 'react';
import { deletePlatformUser } from '../lib/apiClient'; // Fixed capital C

// Added TypeScript definition for the currentUser prop
export default function SuperAdminPanel({ currentUser }: { currentUser: any }) {
    const [target, setTarget] = useState('');

    // The Stealth Check: Hides the entire component from other admins/users
    if (currentUser?.email !== 'aniruddhap626@gmail.com') {
        return null;
    }

    const handleDelete = async () => {
        if (!confirm(`WIPE ALL DATA FOR ${target}? This is permanent.`)) return;
        try {
            await deletePlatformUser(target);
            alert(`${target} wiped successfully.`);
            setTarget('');
        } catch (err) {
            alert("Error deleting user.");
        }
    };

    return (
        <div className="mt-8 p-4 border border-red-900 bg-black rounded-lg">
            <h3 className="text-red-500 font-bold mb-2">RESTRICTED: Boss Override</h3>
            <input
                type="email"
                value={target}
                onChange={(e) => setTarget(e.target.value)}
                placeholder="Enter user email to wipe..."
                className="p-2 text-black rounded mr-2"
            />
            <button onClick={handleDelete} className="bg-red-600 text-white px-4 py-2 rounded font-bold">
                Erase User
            </button>
        </div>
    );
}