import type { Headline } from "./headline.ts";

export const speed = {
  title: [{ text: "Talk at the speed " }, { text: "you think.", italic: true }] satisfies Headline,
  body: "Most people speak several times faster than they type. Voice keeps up, and Insights shows your own pace next to a 40 WPM typist.",
  typing: {
    label: "Typing",
    figure: "40",
    unit: "words per minute",
    keys: ["Q", "W", "E", "R", "T", "Y"],
    ticker: "Hi Ana, quick note on the review. I think we should move it to Friday",
  },
  speaking: {
    label: "Speaking with Voice",
    figure: "Your pace",
    unit: "measured on your Mac, in Insights",
    ticker:
      "Hi Ana, quick note on the review. I think we should move it to Friday, because the deck needs one more pass and Tom is out on Thursday. Does that work for you?",
    listening: "Listening",
  },
};
