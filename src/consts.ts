// Central site configuration for PandaSecurity.
//
// 👉 This is the ONE file to edit for brand text and social links.
//    (Your production domain lives in astro.config.mjs -> `site`.)

export const SITE = {
  name: "PandaSecurity",

  // Homepage <title> and og:title. Inner pages become "<Page> | PandaSecurity".
  title: "PandaSecurity — Smart Contract Security Audits for DeFi & Web3",

  // Default meta description. Any page can override it via the Layout `description` prop.
  description:
    "PandaSecurity is a smart contract security audit firm specializing in DeFi protocol audits, vulnerability research, and secure EVM development. Trusted competitive auditors on Code4rena, Sherlock, Cantina, and Immunefi.",

  email: "coiiasd88@gmail.com",

  // Twitter/X handle for the twitter:site / twitter:creator meta tags.
  twitterHandle: "@0xPandaSecurity",
};

// Social links shown in the footer and used for SEO (schema.org sameAs).
// TODO: replace the "#" placeholders with your real URLs.
export const SOCIALS = {
  twitter: "https://x.com/0xPandaSecurity", // e.g. https://twitter.com/PandaSecurity  (or https://x.com/PandaSecurity)
  telegram: "https://t.me/coffiasd", // e.g. https://t.me/PandaSecurity
  github: "https://github.com/coffiasd",
};
