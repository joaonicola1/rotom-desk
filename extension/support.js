'use strict';
// Set this only after the recipient has confirmed the public profile URL.
const supportURL = '';
const coffee = document.getElementById('coffee');
if (coffee && /^https:\/\/(?:github\.com\/sponsors|livepix\.gg|ko-fi\.com|(?:www\.)?buymeacoffee\.com|apoia\.se)\/[a-zA-Z0-9_][a-zA-Z0-9_-]{0,79}\/?$/.test(supportURL)) {
  coffee.href = supportURL;
  coffee.hidden = false;
}