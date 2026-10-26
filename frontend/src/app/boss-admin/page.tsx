"use client";
import { useAuth } from "@/context/AuthContext";
import SuperAdminPanel from "@/components/SuperAdminPanel";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

export default function BossAdminPage() {
  const { user } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (user && user.email !== "aniruddhap626@gmail.com") {
      router.push("/dashboard");
    }
  }, [user, router]);

  if (!user) return <p className="p-10 text-white">Authenticating...</p>;

  if (user.email !== "aniruddhap626@gmail.com") {
    return (
      <div className="p-10 text-center text-red-500">
        <h1 className="text-2xl font-bold">403 Access Denied</h1>
        <p>Restricted sector.</p>
      </div>
    );
  }

  return (
    <div className="p-10 bg-black min-h-screen">
      <h1 className="text-3xl font-bold text-red-600 mb-6">Phoenix Legends Central Command</h1>
      <SuperAdminPanel currentUser={user} />
    </div>
  );
}
