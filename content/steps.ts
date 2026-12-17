/** Our approach: eight steps from the first conversation to long-term support. */
export interface Step {
  title: string;
  text: string;
  gets: string;
}

export const STEPS: readonly Step[] = [
  { title: "Visit", text: "We come to your office or site and watch the work as it happens today.", gets: "a short note of what slows you down" },
  { title: "Map", text: "Who does what, which forms they fill, which reports actually matter.", gets: "a process map and written scope" },
  { title: "Configure", text: "The core modules set up in your words: fields, approvals, numbering and print formats.", gets: "a configured system to click through" },
  { title: "Build custom", text: "Only what your business truly needs is built on top, in short weekly cycles.", gets: "a working build every week" },
  { title: "Test with your data", text: "Your people test with your real items, customers and scenarios.", gets: "test results and your sign-off" },
  { title: "Train", text: "Hands-on training for each role, on their own screens.", gets: "trained users and simple guides" },
  { title: "Go live", text: "Data migration and a planned switch-over, with us on hand.", gets: "a live system on day one" },
  { title: "Support", text: "Fixes, changes and new reports as the business grows.", gets: "a support channel and release notes" },
];
