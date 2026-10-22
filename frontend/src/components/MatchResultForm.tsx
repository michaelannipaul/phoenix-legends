"use client";

import { useState } from "react";

type MatchResultProps = {
    tournamentId: number;
    player1: string;
    player2: string;
};

export default function MatchResultForm({ tournamentId, player1, player2 }: MatchResultProps) {
    const [score1, setScore1] = useState<number | "">("");
    const [score2, setScore2] = useState<number | "">("");
    const [status, setStatus] = useState<"idle" | "submitting" | "success" | "error">("idle");
    const [errorMessage, setErrorMessage] = useState("");

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        // Client-side validation
        if (score1 === "" || score2 === "" || score1 < 0 || score2 < 0) {
            setErrorMessage("Scores must be valid positive numbers.");
            return;
        }

        setErrorMessage("");
        setStatus("submitting");

        // Optimistic payload
        const payload = {
            tournament_id: tournamentId,
            player1_score: score1,
            player2_score: score2,
        };

        try {
            const token = localStorage.getItem("token"); // Or fetch from secure cookie
            const res = await fetch("http://127.0.0.1:8000/api/matches/", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${token}`
                },
                body: JSON.stringify(payload),
            });

            if (!res.ok) throw new Error("Backend validation failed");

            setStatus("success");
            // Form reset or redirect can happen here
        } catch (err) {
            console.error(err);
            setStatus("error");
            setErrorMessage("Failed to save match result. Reverting changes.");
        }
    };

    return (
        <form onSubmit={handleSubmit} className="bg-[#0a0a0a] p-6 rounded-xl border border-gray-800 w-full max-w-md">
            <h3 className="text-xl text-red-500 font-bold mb-4 font-['Orbitron']">Report Match Score</h3>

            {errorMessage && <div className="text-red-500 text-sm mb-3">{errorMessage}</div>}
            {status === "success" && <div className="text-green-500 text-sm mb-3">Score submitted successfully!</div>}

            <div className="flex items-center justify-between mb-6">
                <div className="flex flex-col items-center">
                    <label className="text-gray-400 mb-1">{player1}</label>
                    <input
                        type="number"
                        min="0"
                        value={score1}
                        onChange={(e) => setScore1(parseInt(e.target.value))}
                        className="w-16 p-2 bg-black border border-gray-700 text-white rounded text-center focus:border-red-500 outline-none"
                    />
                </div>
                <span className="text-2xl text-gray-600 font-bold">VS</span>
                <div className="flex flex-col items-center">
                    <label className="text-gray-400 mb-1">{player2}</label>
                    <input
                        type="number"
                        min="0"
                        value={score2}
                        onChange={(e) => setScore2(parseInt(e.target.value))}
                        className="w-16 p-2 bg-black border border-gray-700 text-white rounded text-center focus:border-red-500 outline-none"
                    />
                </div>
            </div>

            <button
                type="submit"
                disabled={status === "submitting"}
                className="w-full bg-gradient-to-r from-red-600 to-orange-500 hover:from-red-500 hover:to-orange-400 text-white font-bold py-2 px-4 rounded transition-all disabled:opacity-50"
            >
                {status === "submitting" ? "Submitting..." : "Confirm Result"}
            </button>
        </form>
    );
}