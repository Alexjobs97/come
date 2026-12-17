/** @type {import('tailwindcss').Config} */
const v = (name) => `rgb(var(--${name}) / <alpha-value>)`;

export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        display: ['"Bricolage Grotesque Variable"', "ui-rounded", "system-ui", "sans-serif"],
        sans: ['"Figtree Variable"', "system-ui", "-apple-system", "Segoe UI", "sans-serif"],
      },
      colors: {
        // neutri che cambiano con il tema
        paper: v("paper"),
        panel: v("panel"),
        ink: v("ink"),
        muted: v("muted"),
        line: v("line"),
        // colori "della spesa": uguali in chiaro e scuro (il testo sopra è sempre block-ink)
        tomato: "#FF5A3C",
        lemon: "#FFD43B",
        basil: "#3DD68C",
        bubble: "#FF9EC4",
        tangerine: "#FFA62B",
        peri: "#8EA2FF",
        lilac: "#C9A7FF",
        ocean: "#3B4BFF",
        mint: "#5CE1E6",
        lime: "#B8E986",
        "block-ink": "#1B1530",
      },
      borderRadius: { blob: "28px", tile: "22px" },
      keyframes: {
        sheetUp: { "0%": { transform: "translateY(24px)", opacity: "0" }, "100%": { transform: "translateY(0)", opacity: "1" } },
        pop: { "0%": { transform: "scale(.94)", opacity: "0" }, "100%": { transform: "scale(1)", opacity: "1" } },
        ring: { "0%,100%": { transform: "rotate(0)" }, "20%": { transform: "rotate(-12deg)" }, "40%": { transform: "rotate(10deg)" }, "60%": { transform: "rotate(-6deg)" } },
      },
      animation: { sheetUp: "sheetUp .22s ease-out both", pop: "pop .16s ease-out both", ring: "ring .7s ease-in-out infinite" },
    },
  },
  plugins: [],
};
