// Lighthouse settings shared by every page audit (mobile emulation, simulated 4G).
export default {
  extends: "lighthouse:default",
  settings: {
    onlyCategories: ["performance", "accessibility", "best-practices", "seo"],
    formFactor: "mobile",
    throttlingMethod: "simulate",
    skipAudits: ["uses-http2"], // local server is HTTP/1.1; the host decides this.
  },
};

// Minimum category scores (0–100). A page below these counts as a finding.
export const budgets = { performance: 80, accessibility: 90, "best-practices": 90, seo: 90 };

// Core Web Vitals "good" thresholds (Google).
export const vitals = {
  "largest-contentful-paint": { good: 2500, unit: "ms", label: "Largest Contentful Paint" },
  "cumulative-layout-shift": { good: 0.1, unit: "", label: "Cumulative Layout Shift" },
  "total-blocking-time": { good: 200, unit: "ms", label: "Total Blocking Time (lab proxy for INP)" },
  "first-contentful-paint": { good: 1800, unit: "ms", label: "First Contentful Paint" },
  "speed-index": { good: 3400, unit: "ms", label: "Speed Index" },
};
