/** Public contact address: the policy pages and the footer's feedback link. */
export const CONTACT = "maildawid.dev@gmail.com";
export const FEEDBACK_URL = `mailto:${CONTACT}?subject=${encodeURIComponent("Lost Ark Hub feedback")}`;
/** An email to report a shared raid group, with its link filled in. */
export const reportUrl = (link: string) => `mailto:${CONTACT}?subject=${encodeURIComponent("Report a shared group")}&body=${encodeURIComponent(`${link}\n\nWhat's wrong with it: `)}`;
