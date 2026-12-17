"use client";

import { useEffect, useState, type ReactNode } from "react";

export function useInView(threshold = 0.05, immediate = false) {
  const [node, setNode] = useState<HTMLDivElement | null>(null);
  const [inView, setInView] = useState(immediate);

  useEffect(() => {
    if (!node) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        setInView(entry.isIntersecting);
      },
      { threshold, rootMargin: "0px 0px -10px 0px" }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [node, threshold]);

  return { ref: setNode, inView };
}

interface TextRevealProps {
  children: ReactNode;
  delay?: number;
  immediate?: boolean;
  className?: string;
}

/**
 * Masked upward text reveal that plays on enter and retreats on exit,
 * so scrolling back to the top resets it and scrolling down replays it.
 */
export function TextReveal({
  children,
  delay = 0,
  immediate = false,
  className = "",
}: TextRevealProps) {
  const { ref, inView } = useInView(0.05, immediate);

  return (
    <div ref={ref} className={`overflow-hidden ${className}`}>
      <div
        className={
          inView
            ? "reveal-text-inner"
            : "translate-y-[115%] opacity-0 transition-all duration-300 ease-out"
        }
        style={inView ? { animationDelay: `${delay}ms` } : undefined}
      >
        {children}
      </div>
    </div>
  );
}

interface FadeRevealProps {
  children: ReactNode;
  delay?: number;
  immediate?: boolean;
  className?: string;
}

/**
 * Smooth fade + upward slide reveal that plays on enter and retreats on exit.
 */
export function FadeReveal({
  children,
  delay = 0,
  immediate = false,
  className = "",
}: FadeRevealProps) {
  const { ref, inView } = useInView(0.05, immediate);

  return (
    <div
      ref={ref}
      className={`${
        inView
          ? "reveal-fade-up"
          : "translate-y-[18px] opacity-0 transition-all duration-300 ease-out"
      } ${className}`}
      style={inView ? { animationDelay: `${delay}ms` } : undefined}
    >
      {children}
    </div>
  );
}
