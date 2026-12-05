/*
 * The sample-data (demo mode) flag in localStorage, and a one-line script
 * that copies it onto <html data-sample> before first paint. The top bar's
 * placeholder reads that attribute to hold the pill's space, so the bar
 * doesn't shift when the browser-only pill arrives. Kept apart from
 * lib/db.ts so the root layout can import it without the database code.
 */
export const DEMO_FLAG_KEY = "stacked:demo-mode";

export const SAMPLE_FLAG_SCRIPT = `try{if(localStorage.getItem(${JSON.stringify(DEMO_FLAG_KEY)})==="1")document.documentElement.setAttribute("data-sample","")}catch(e){}`;
