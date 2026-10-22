"use client";

import React, { useRef } from "react";
import { Tournament } from "@/types";
import TournamentCard from "./TournamentCard";
import { ChevronLeft, ChevronRight, Flame } from "lucide-react";

interface TournamentCarouselProps {
  tournaments: Tournament[];
  onRegister: (id: number) => void;
  registeredIds: number[];
  registeringId: number | null;
}

export const TournamentCarousel: React.FC<TournamentCarouselProps> = ({
  tournaments,
  onRegister,
  registeredIds,
  registeringId,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);

  const scrollLeft = () => {
    containerRef.current?.scrollBy({ left: -400, behavior: "smooth" });
  };

  const scrollRight = () => {
    containerRef.current?.scrollBy({ left: 400, behavior: "smooth" });
  };

  // Show up to 8 top tournaments for the carousel track
  const displayTournaments = tournaments.slice(0, 8);

  if (displayTournaments.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-neutral-800 p-8 text-center text-neutral-500">
        No active tournaments available at this time.
      </div>
    );
  }

  return (
    <div className="relative">
      {/* Carousel Controls */}
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Flame className="h-5 w-5 text-[#ff5500] animate-pulse" />
          <h2 className="text-xl font-bold text-white font-display">
            Featured Tournaments & Qualifiers
          </h2>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={scrollLeft}
            aria-label="Previous Tournament"
            className="rounded-lg border border-[#272730] bg-[#121216] p-2 text-neutral-300 transition-colors hover:border-[#ff5500] hover:text-white cursor-pointer"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            onClick={scrollRight}
            aria-label="Next Tournament"
            className="rounded-lg border border-[#272730] bg-[#121216] p-2 text-neutral-300 transition-colors hover:border-[#ff5500] hover:text-white cursor-pointer"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Horizontal Scrolling Track */}
      <div
        ref={containerRef}
        className="flex flex-row overflow-x-auto snap-x snap-mandatory gap-6 no-scrollbar scroll-smooth pb-4 pt-1"
      >
        {displayTournaments.map((tourney) => {
          const isRegistered = registeredIds.includes(tourney.id);
          const isRegistering = registeringId === tourney.id;

          return (
            <div
              key={tourney.id}
              className="snap-start flex-shrink-0 w-[300px] sm:w-[350px] md:w-[380px]"
            >
              <TournamentCard
                tournament={tourney}
                onRegister={onRegister}
                isRegistered={isRegistered}
                isRegistering={isRegistering}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default TournamentCarousel;
