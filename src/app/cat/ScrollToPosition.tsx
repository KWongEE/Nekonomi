"use client";

// A sideways-scrolling box that opens scrolled to a point, given as a
// fraction of its width (0 = start, 1 = end). The Year view uses it on phones
// to start at the current week instead of January.
import { useEffect, useRef } from "react";

export function ScrollToPosition({
  fraction,
  className,
  children,
}: {
  fraction: number;
  className?: string;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = ref.current;
    if (!box || box.scrollWidth <= box.clientWidth) return;
    box.scrollLeft = fraction * box.scrollWidth - box.clientWidth / 2;
  }, [fraction]);
  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}
