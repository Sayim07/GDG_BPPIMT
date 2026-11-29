import * as React from "react";

interface GridBackgroundProps {
  className?: string;
  variant?: "default" | "warm-paper" | "retro-green" | "retro-red" | "gdg-violet";
}

/**
 * Grid Background Component
 * Supports default modern cyber-blue grid, retro warm-paper, retro-green, or retro-red technical grid.
 */
export function GridBackground({
  className = "",
  variant = "default",
}: GridBackgroundProps) {
  if (variant === "gdg-violet") {
    return (
      <div
        className={`pointer-events-none absolute inset-0 z-0 overflow-hidden ${className}`}
        aria-hidden="true"
      >
        {/* 1. Ultra-subtle violet top glow — softer than any other variant */}
        <div className="absolute top-0 inset-x-0 h-[500px] bg-gradient-to-b from-[#673AB7]/10 via-[#EDE7F6]/15 to-transparent dark:from-[#673AB7]/8 dark:via-transparent pointer-events-none" />

        {/* 2. Full-height orthogonal grid — lines at 0.12 opacity */}
        <div
          className="absolute inset-0"
          style={{
            backgroundImage: `
              linear-gradient(to right, rgba(103, 58, 183, 0.12) 1px, transparent 1px),
              linear-gradient(to bottom, rgba(103, 58, 183, 0.12) 1px, transparent 1px)
            `,
            backgroundSize: "48px 48px",
          }}
        />

        {/* 3. Barely-there intersection dots */}
        <div
          className="absolute inset-0 opacity-20 dark:opacity-12"
          style={{
            backgroundImage: `radial-gradient(circle, rgba(103, 58, 183, 0.4) 1px, transparent 1px)`,
            backgroundSize: "48px 48px",
          }}
        />
      </div>
    );
  }

  if (variant === "retro-red") {
    return (
      <div
        className={`pointer-events-none absolute inset-0 z-0 overflow-hidden ${className}`}
        aria-hidden="true"
      >
        {/* 1. Subtle Reddish Sunbeam / Ambient Glow */}
        <div className="absolute top-0 inset-x-0 h-[700px] bg-gradient-to-b from-[#EA4335]/12 via-[#FDF2F2]/20 to-transparent dark:from-[#EA4335]/10 dark:via-transparent pointer-events-none" />

        {/* 2. Full-Height Uniform Reddish Orthogonal Grid */}
        <div
          className="absolute inset-0"
          style={{
            backgroundImage: `
              linear-gradient(to right, rgba(234, 67, 53, 0.14) 1px, transparent 1px),
              linear-gradient(to bottom, rgba(234, 67, 53, 0.14) 1px, transparent 1px)
            `,
            backgroundSize: "48px 48px",
          }}
        />

        {/* 3. Subtle micro-point intersection dots for architectural texture */}
        <div
          className="absolute inset-0 opacity-20 dark:opacity-12"
          style={{
            backgroundImage: `radial-gradient(circle, rgba(234, 67, 53, 0.4) 1px, transparent 1px)`,
            backgroundSize: "48px 48px",
          }}
        />
      </div>
    );
  }

  if (variant === "retro-green") {
    return (
      <div
        className={`pointer-events-none absolute inset-0 z-0 overflow-hidden ${className}`}
        aria-hidden="true"
      >
        {/* 1. Subtle Greenish Sunbeam / Ambient Glow */}
        <div className="absolute top-0 inset-x-0 h-[700px] bg-gradient-to-b from-[#34A853]/12 via-[#EEF7EE]/20 to-transparent dark:from-[#34A853]/10 dark:via-transparent pointer-events-none" />

        {/* 2. Full-Height Uniform Greenish Orthogonal Grid */}
        <div
          className="absolute inset-0"
          style={{
            backgroundImage: `
              linear-gradient(to right, rgba(52, 168, 83, 0.14) 1px, transparent 1px),
              linear-gradient(to bottom, rgba(52, 168, 83, 0.14) 1px, transparent 1px)
            `,
            backgroundSize: "48px 48px",
          }}
        />

        {/* 3. Subtle micro-point intersection dots for architectural texture */}
        <div
          className="absolute inset-0 opacity-20 dark:opacity-12"
          style={{
            backgroundImage: `radial-gradient(circle, rgba(52, 168, 83, 0.4) 1px, transparent 1px)`,
            backgroundSize: "48px 48px",
          }}
        />
      </div>
    );
  }

  if (variant === "warm-paper") {
    return (
      <div
        className={`pointer-events-none absolute inset-0 z-0 overflow-hidden ${className}`}
        aria-hidden="true"
      >
        {/* 1. Subtle Warm Sunbeam / Paper Ambient Glow */}
        <div className="absolute top-0 inset-x-0 h-[700px] bg-gradient-to-b from-[#FBBC04]/10 via-[#F5EEDB]/20 to-transparent dark:from-[#FBBC04]/8 dark:via-transparent pointer-events-none" />

        {/* 2. Full-Height Uniform Warm Orthogonal Grid (Matching placement tracker style) */}
        <div
          className="absolute inset-0"
          style={{
            backgroundImage: `
              linear-gradient(to right, rgba(160, 140, 95, 0.13) 1px, transparent 1px),
              linear-gradient(to bottom, rgba(160, 140, 95, 0.13) 1px, transparent 1px)
            `,
            backgroundSize: "48px 48px",
          }}
        />

        {/* 3. Subtle micro-point intersection dots for architectural texture */}
        <div
          className="absolute inset-0 opacity-15 dark:opacity-10"
          style={{
            backgroundImage: `radial-gradient(circle, rgba(130, 110, 70, 0.35) 1px, transparent 1px)`,
            backgroundSize: "48px 48px",
          }}
        />
      </div>
    );
  }

  return (
    <div
      className={`pointer-events-none absolute inset-0 z-0 overflow-hidden ${className}`}
      aria-hidden="true"
    >
      {/* 1. Static Subtle Ambient GDG Top Glow (Zero blinking or pulsing) */}
      <div className="absolute top-0 inset-x-0 h-[600px] bg-gradient-to-b from-[#4285F4]/8 via-[#EA4335]/3 to-transparent pointer-events-none" />

      {/* 2. Full-Height Uniform 40px Orthogonal Grid (Consistently visible all the way down) */}
      <div
        className="absolute inset-0"
        style={{
          backgroundImage: `
            linear-gradient(to right, rgba(66, 133, 244, 0.08) 1px, transparent 1px),
            linear-gradient(to bottom, rgba(66, 133, 244, 0.08) 1px, transparent 1px)
          `,
          backgroundSize: "40px 40px",
        }}
      />

      {/* 3. Full-Height Uniform Cross Diagonal Pattern (meghtrix style) */}
      <div
        className="absolute inset-0 opacity-25 dark:opacity-20"
        style={{
          backgroundImage: `
            repeating-linear-gradient(45deg, rgba(66, 133, 244, 0.05) 0, rgba(66, 133, 244, 0.05) 1px, transparent 1px, transparent 24px),
            repeating-linear-gradient(-45deg, rgba(66, 133, 244, 0.05) 0, rgba(66, 133, 244, 0.05) 1px, transparent 1px, transparent 24px)
          `,
        }}
      />
    </div>
  );
}
