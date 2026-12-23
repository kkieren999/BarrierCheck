// PUBLIC configuration used by both the web app and the function deployment.
// Register this web app with Firebase App Check (reCAPTCHA v3) before enabling.
// Never put the reCAPTCHA secret or OpenAI API key here.
(function (root) {
  "use strict";
  const config = Object.freeze({ enabled: false, siteKey: "" });
  if (typeof module === "object" && module.exports) {
    module.exports = config;
  } else {
    root.BarrierAIConfig = config;
  }
})(typeof window === "object" ? window : globalThis);
