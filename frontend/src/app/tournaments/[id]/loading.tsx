import { TournamentSkeleton } from "./page";
import LoadingSpinner from "@/components/LoadingSpinner";

export default function Loading() {
  return (
    <div className="min-h-screen bg-transparent text-white px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <div className="flex justify-center py-6">
        <LoadingSpinner size="lg" variant="football" label="PREPARING MATCH ARENA..." />
      </div>
      <TournamentSkeleton />
    </div>
  );
}
