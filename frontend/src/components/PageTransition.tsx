"use client";

import React, { Suspense } from "react";
import { usePathname } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";

interface PageTransitionProps {
  children: React.ReactNode;
}

/**
 * Internal component containing the pathname hook and Framer Motion animation logic.
 */
const TransitionContent: React.FC<PageTransitionProps> = ({ children }) => {
  const pathname = usePathname();

  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={pathname}
        initial={{ opacity: 0, y: 15 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -10 }}
        transition={{
          duration: 0.4,
          ease: "easeOut",
        }}
        className="w-full flex-1 flex flex-col"
      >
        {children}
      </motion.div>
    </AnimatePresence>
  );
};

/**
 * Main PageTransition component wrapped in a React Suspense boundary
 * to satisfy Next.js prerendering requirements for usePathname().
 */
export const PageTransition: React.FC<PageTransitionProps> = ({ children }) => {
  return (
    <Suspense fallback={<>{children}</>}>
      <TransitionContent>{children}</TransitionContent>
    </Suspense>
  );
};

export default PageTransition;
