import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: ["./src/pages/**/*.{js,ts,jsx,tsx,mdx}", "./src/components/**/*.{js,ts,jsx,tsx,mdx}", "./src/app/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: { nexus: {
        bg: "#06100F", surface: "#0A1817", card: "#10211F", border: "#1E3A36",
        primary: "#34D399", "primary-hover": "#6EE7B7", secondary: "#22D3EE", accent: "#5EEAD4",
        muted: "#8FA8A5", success: "#34D399", warning: "#FBBF24", danger: "#FB7185",
      } },
      fontFamily: { sans: ["var(--font-inter)", "system-ui", "sans-serif"], display: ["var(--font-cal)", "system-ui", "sans-serif"] },
      borderRadius: { xl: "1rem", "2xl": "1.25rem", "3xl": "1.5rem" },
      boxShadow: { glow: "0 0 40px -10px rgba(52, 211, 153, 0.28)", "glow-sm": "0 0 20px -5px rgba(34, 211, 238, 0.2)", card: "0 4px 24px -4px rgba(0, 0, 0, 0.4)" },
      backgroundImage: {
        "grid-pattern": "linear-gradient(to right, rgba(30, 58, 54, 0.4) 1px, transparent 1px), linear-gradient(to bottom, rgba(30, 58, 54, 0.4) 1px, transparent 1px)",
        "radial-glow": "radial-gradient(ellipse 80% 50% at 50% -20%, rgba(34, 211, 238, 0.17), transparent)",
        "hero-gradient": "linear-gradient(135deg, #06100F 0%, #0A1817 48%, #10211F 100%)",
      },
      animation: { "fade-in": "fadeIn 0.6s ease-out", "slide-up": "slideUp 0.6s ease-out", "pulse-slow": "pulse 4s cubic-bezier(0.4, 0, 0.6, 1) infinite", float: "float 6s ease-in-out infinite", "gradient-x": "gradientX 8s ease infinite" },
      keyframes: {
        fadeIn: { "0%": { opacity: "0" }, "100%": { opacity: "1" } },
        slideUp: { "0%": { opacity: "0", transform: "translateY(20px)" }, "100%": { opacity: "1", transform: "translateY(0)" } },
        float: { "0%, 100%": { transform: "translateY(0)" }, "50%": { transform: "translateY(-12px)" } },
        gradientX: { "0%, 100%": { backgroundPosition: "0% 50%" }, "50%": { backgroundPosition: "100% 50%" } },
      },
    },
  },
  plugins: [require("@tailwindcss/typography")],
};

export default config;
